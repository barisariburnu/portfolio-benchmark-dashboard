import { Prisma } from "@prisma/client"
import { describe, expect, it, vi } from "vitest"

import { createPrismaPortfolioRepositories } from "@/services/portfolio/prisma-repositories"

const marketDate = (value: string) => new Date(`${value}T00:00:00.000Z`)
const instant = (value: string) => new Date(value)

describe("Prisma portfolio repositories", () => {
  it("maps owned source events without losing decimal precision", async () => {
    const client = {
      capitalFlow: { findMany: vi.fn().mockResolvedValue([{
        id: "flow-1", userId: "user-1", kind: "DEPOSIT", marketDate: marketDate("2025-01-02"),
        amountUSD: new Prisma.Decimal("101.123456"), sequence: 1, notes: "funding",
        createdAt: instant("2025-01-02T10:00:00.000Z"), updatedAt: instant("2025-01-02T10:01:00.000Z"),
        trade: { id: "trade-1" },
      }]) },
      trade: { findMany: vi.fn().mockResolvedValue([{
        id: "trade-1", userId: "user-1", kind: "BUY", symbol: " vti ", marketDate: marketDate("2025-01-02"),
        priceUSD: new Prisma.Decimal("100.12345678"), quantity: new Prisma.Decimal("1.000000000001"),
        commissionUSD: new Prisma.Decimal("1.000000"), capitalFlowId: "flow-1", sequence: 2, notes: null,
        createdAt: instant("2025-01-02T10:00:00.000Z"), updatedAt: instant("2025-01-02T10:01:00.000Z"),
      }]) },
      dividendEvent: { findMany: vi.fn().mockResolvedValue([{
        id: "dividend-1", userId: "user-1", kind: "DRIP", symbol: "vti", marketDate: marketDate("2025-02-03"),
        grossUSD: new Prisma.Decimal("10.000000"), withholdingUSD: new Prisma.Decimal("1.500000"),
        netUSD: new Prisma.Decimal("8.500000"), reinvestmentPriceUSD: new Prisma.Decimal("101.12345678"),
        reinvestedQuantity: new Prisma.Decimal("0.084055999999"), sequence: 3, notes: null,
        createdAt: instant("2025-02-03T10:00:00.000Z"), updatedAt: instant("2025-02-03T10:01:00.000Z"),
      }]) },
      marketObservation: { findMany: vi.fn() },
      fxObservation: { findMany: vi.fn() },
      benchmarkDefinition: { findMany: vi.fn() },
    }

    const repositories = createPrismaPortfolioRepositories(client as never)
    const result = await repositories.sourceEvents.listForUser("user-1", "2025-12-31")

    expect(result.capitalFlows[0]).toMatchObject({
      eventType: "CAPITAL_FLOW", marketDate: "2025-01-02", linkedTradeId: "trade-1",
    })
    expect(result.capitalFlows[0].amountUSD.toFixed(6)).toBe("101.123456")
    expect(result.trades[0]).toMatchObject({
      eventType: "TRADE", symbol: "VTI", capitalFlowId: "flow-1",
    })
    expect(result.trades[0].quantity.toFixed(12)).toBe("1.000000000001")
    expect(result.dividends[0].reinvestedQuantity?.toFixed(12)).toBe("0.084055999999")
  })

  it("maps persisted close, adjusted close, FX, and benchmark definitions", async () => {
    const fetchedAt = instant("2025-03-01T12:00:00.000Z")
    const client = {
      capitalFlow: { findMany: vi.fn() }, trade: { findMany: vi.fn() }, dividendEvent: { findMany: vi.fn() },
      marketObservation: { findMany: vi.fn().mockResolvedValue([{
        symbol: "VTI", marketDate: marketDate("2025-02-28"), source: "fixture",
        closeUSD: new Prisma.Decimal("300.12345678"), adjustedCloseUSD: new Prisma.Decimal("299.87654321"),
        freshness: "FRESH", fetchedAt,
      }]) },
      fxObservation: { findMany: vi.fn().mockResolvedValue([{
        pair: "USDTRY", marketDate: marketDate("2025-02-28"), source: "fixture",
        rate: new Prisma.Decimal("36.12345678"), freshness: "STALE", fetchedAt,
      }]) },
      benchmarkDefinition: { findMany: vi.fn().mockResolvedValue([{
        id: "b1", userId: "user-1", symbol: " vti ", displayName: "US Market", sortOrder: 1,
        methodologyVersion: "pure-adjusted-close",
      }]) },
    }
    const repositories = createPrismaPortfolioRepositories(client as never)

    const market = await repositories.marketData.listMarketObservations("vti", "2025-01-01", "2025-03-01")
    const fx = await repositories.marketData.listFxObservations("USDTRY", "2025-01-01", "2025-03-01")
    const benchmarks = await repositories.benchmarks.listForUser("user-1")

    expect(market[0].adjustedCloseUSD?.toFixed(8)).toBe("299.87654321")
    expect(fx[0]).toMatchObject({ pair: "USDTRY", marketDate: "2025-02-28", freshness: "STALE" })
    expect(fx[0].rate.toFixed(8)).toBe("36.12345678")
    expect(benchmarks[0]).toMatchObject({ symbol: "VTI", methodologyVersion: "pure-adjusted-close" })
  })
})
