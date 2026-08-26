import { PrismaPg } from "@prisma/adapter-pg"
import { PrismaClient } from "@prisma/client"
import { Pool } from "pg"
import { afterAll, beforeEach, describe, expect, it } from "vitest"

import {
  createCapitalFlow,
  createDividend,
  createLinkedInvestment,
  createSale,
  IdempotencyConflictError,
  InsufficientCashError,
  InsufficientQuantityError,
  ReversalConflictError,
  reverseSourceEvent,
} from "@/services/portfolio/source-event-commands"
import { createPrismaPortfolioRepositories } from "@/services/portfolio/prisma-repositories"

const pool = new Pool({
  connectionString: process.env.TEST_DATABASE_URL
    ?? "postgresql://portfolio_test_admin:portfolio_test_only@127.0.0.1:55438/portfolio_test",
  max: 3,
})
const client = new PrismaClient({ adapter: new PrismaPg(pool) })

describe("PostgreSQL exact source-event commands", () => {
  beforeEach(async () => {
    await client.$executeRawUnsafe(`
      truncate table
        "AuthThrottle", "BenchmarkDefinition", "FxObservation", "MarketObservation",
        "DividendEvent", "Trade", "CapitalFlow", "Setting", "User"
      restart identity cascade
    `)
    await client.user.create({ data: {
      id: "user-1", username: "owner", passwordHash: "hash", passwordScheme: "ARGON2ID",
    } })
  })

  afterAll(async () => {
    await client.$disconnect()
    await pool.end()
  })

  it("atomically creates one linked USD deposit and BUY at declared scales", async () => {
    const result = await createLinkedInvestment({
      client, userId: "user-1", marketDate: "2025-01-02", contributionUSD: "101.123457",
      symbol: "vti", priceUSD: "100.12345678", quantity: "1.000000000000",
      commissionUSD: "1.000000", idempotencyKey: "investment-20250102-0001",
    })
    expect(result.created).toBe(true)
    const [flows, trades] = await Promise.all([client.capitalFlow.findMany(), client.trade.findMany()])
    expect(flows).toHaveLength(1)
    expect(trades).toHaveLength(1)
    expect(flows[0].amountUSD.toFixed(6)).toBe("101.123457")
    expect(trades[0].priceUSD.toFixed(8)).toBe("100.12345678")
    expect(trades[0].capitalFlowId).toBe(flows[0].id)
  })

  it("returns the original pair for an identical retry and conflicts on changed input", async () => {
    const input = {
      client, userId: "user-1", marketDate: "2025-01-02" as const, contributionUSD: "101",
      symbol: "VTI", priceUSD: "100", quantity: "1", commissionUSD: "1",
      idempotencyKey: "investment-20250102-0001",
    }
    const first = await createLinkedInvestment(input)
    const retry = await createLinkedInvestment(input)
    expect(retry.created).toBe(false)
    expect(retry.trade.id).toBe(first.trade.id)
    await expect(createLinkedInvestment({ ...input, notes: "changed" })).rejects.toBeInstanceOf(IdempotencyConflictError)
    expect(await client.trade.count()).toBe(1)
  })

  it("persists neither leg when contribution reconciliation fails", async () => {
    await expect(createLinkedInvestment({
      client, userId: "user-1", marketDate: "2025-01-02", contributionUSD: "100",
      symbol: "VTI", priceUSD: "100", quantity: "1", commissionUSD: "1",
      idempotencyKey: "investment-20250102-0001",
    })).rejects.toBeInstanceOf(RangeError)
    expect(await client.capitalFlow.count()).toBe(0)
    expect(await client.trade.count()).toBe(0)
  })

  it("rejects withdrawals above external and realized cash", async () => {
    await createCapitalFlow({
      client, userId: "user-1", kind: "DEPOSIT", marketDate: "2025-01-02", amountUSD: "50",
      idempotencyKey: "deposit-20250102-0001",
    })
    await expect(createCapitalFlow({
      client, userId: "user-1", kind: "WITHDRAWAL", marketDate: "2025-01-03", amountUSD: "51",
      idempotencyKey: "withdraw-20250103-0001",
    })).rejects.toBeInstanceOf(InsufficientCashError)
    expect(await client.capitalFlow.count()).toBe(1)
  })

  it("stores DRIP as a dividend lot source without commission or external cash flow", async () => {
    const result = await createDividend({
      client, userId: "user-1", kind: "DRIP", marketDate: "2025-01-15", symbol: "vti",
      grossUSD: "10", withholdingUSD: "1.5", netUSD: "8.5",
      reinvestmentPriceUSD: "100", reinvestedQuantity: "0.085",
      idempotencyKey: "dividend-20250115-0001",
    })
    expect(result.created).toBe(true)
    expect(result.dividend.netUSD.toFixed(6)).toBe("8.500000")
    expect(result.dividend.reinvestedQuantity?.toFixed(12)).toBe("0.085000000000")
    expect(await client.capitalFlow.count()).toBe(0)
    expect(await client.trade.count()).toBe(0)
  })

  it("creates an idempotent sale only within available share quantity", async () => {
    await createLinkedInvestment({
      client, userId: "user-1", marketDate: "2025-01-02", contributionUSD: "101",
      symbol: "VTI", priceUSD: "100", quantity: "1", commissionUSD: "1",
      idempotencyKey: "investment-20250102-0001",
    })
    const input = {
      client, userId: "user-1", marketDate: "2025-02-03" as const, symbol: "vti",
      priceUSD: "110", quantity: "0.4", commissionUSD: "1", idempotencyKey: "sale-20250203-0001",
    }
    const first = await createSale(input)
    const retry = await createSale(input)
    expect(first.created).toBe(true)
    expect(retry.created).toBe(false)
    expect(retry.trade.id).toBe(first.trade.id)
    expect(await client.trade.count({ where: { kind: "SELL" } })).toBe(1)

    await expect(createSale({ ...input, quantity: "0.7", idempotencyKey: "sale-20250203-0002" }))
      .rejects.toBeInstanceOf(InsufficientQuantityError)
  })

  it("reverses linked source events without deleting their audit record", async () => {
    const created = await createLinkedInvestment({
      client, userId: "user-1", marketDate: "2025-01-02", contributionUSD: "101",
      symbol: "VTI", priceUSD: "100", quantity: "1", commissionUSD: "1",
      idempotencyKey: "investment-20250102-0001",
    })

    const result = await reverseSourceEvent({
      client, userId: "user-1", eventId: created.trade.id, reason: "Broker ekstresi düzeltmesi",
    })
    expect(result.reversedIds).toEqual(expect.arrayContaining([created.trade.id, created.capitalFlow.id]))
    expect(await client.trade.count()).toBe(1)
    expect(await client.capitalFlow.count()).toBe(1)
    expect((await client.trade.findUniqueOrThrow({ where: { id: created.trade.id } })).reversedAt).not.toBeNull()
    expect((await client.capitalFlow.findUniqueOrThrow({ where: { id: created.capitalFlow.id } })).reversalReason)
      .toBe("Broker ekstresi düzeltmesi")
    const repository = createPrismaPortfolioRepositories(client)
    expect((await repository.sourceEvents.listForUser("user-1", "2025-12-31")).trades).toHaveLength(0)
    const history = await repository.sourceEvents.listForUser("user-1", "2025-12-31", { includeReversed: true })
    expect(history.trades[0]).toMatchObject({ id: created.trade.id, reversalReason: "Broker ekstresi düzeltmesi" })
  })

  it("rejects a reversal that would make a later source event impossible", async () => {
    const investment = await createLinkedInvestment({
      client, userId: "user-1", marketDate: "2025-01-02", contributionUSD: "101",
      symbol: "VTI", priceUSD: "100", quantity: "1", commissionUSD: "1",
      idempotencyKey: "investment-20250102-0001",
    })
    await createSale({
      client, userId: "user-1", marketDate: "2025-02-03", symbol: "VTI",
      priceUSD: "110", quantity: "0.5", commissionUSD: "1", idempotencyKey: "sale-20250203-0001",
    })

    await expect(reverseSourceEvent({
      client, userId: "user-1", eventId: investment.trade.id, reason: "Yanlış kayıt",
    })).rejects.toBeInstanceOf(ReversalConflictError)
    expect((await client.trade.findUniqueOrThrow({ where: { id: investment.trade.id } })).reversedAt).toBeNull()
  })
})
