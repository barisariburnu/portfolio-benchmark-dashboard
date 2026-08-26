import { Prisma, type PrismaClient } from "@prisma/client"
import Decimal from "decimal.js"

import { storedMoney, storedPrice, storedQuantity } from "../../domain/portfolio/money"
import type { MarketDate } from "../../domain/portfolio/types"

export class IdempotencyConflictError extends Error {}
export class InsufficientCashError extends Error {}

export interface CreateCapitalFlowInput {
  client: PrismaClient
  userId: string
  kind: "DEPOSIT" | "WITHDRAWAL"
  marketDate: MarketDate
  amountUSD: string
  idempotencyKey: string
  notes?: string
}

export interface CreateLinkedInvestmentInput {
  client: PrismaClient
  userId: string
  marketDate: MarketDate
  contributionUSD: string
  symbol: string
  priceUSD: string
  quantity: string
  commissionUSD: string
  idempotencyKey: string
  notes?: string
}

export interface CreateDividendInput {
  client: PrismaClient
  userId: string
  kind: "DRIP" | "CASH"
  marketDate: MarketDate
  symbol: string
  grossUSD?: string
  withholdingUSD?: string
  netUSD: string
  reinvestmentPriceUSD?: string
  reinvestedQuantity?: string
  idempotencyKey: string
  notes?: string
}

const asDate = (value: MarketDate) => new Date(`${value}T00:00:00.000Z`)

function equalDecimal(left: Decimal.Value, right: Decimal.Value): boolean {
  return new Decimal(left).eq(right)
}

function equalNotes(left: string | null, right: string | undefined): boolean {
  return left === (right ?? null)
}

async function nextSequence(tx: Prisma.TransactionClient, userId: string, date: Date): Promise<number> {
  const [flow, trade, dividend] = await Promise.all([
    tx.capitalFlow.aggregate({ where: { userId, marketDate: date }, _max: { sequence: true } }),
    tx.trade.aggregate({ where: { userId, marketDate: date }, _max: { sequence: true } }),
    tx.dividendEvent.aggregate({ where: { userId, marketDate: date }, _max: { sequence: true } }),
  ])
  return Math.max(flow._max.sequence ?? -1, trade._max.sequence ?? -1, dividend._max.sequence ?? -1) + 1
}

async function availableCashUSD(
  tx: Prisma.TransactionClient,
  userId: string,
  throughDate: Date,
): Promise<Decimal> {
  const [flows, trades, dividends] = await Promise.all([
    tx.capitalFlow.findMany({ where: { userId, marketDate: { lte: throughDate } } }),
    tx.trade.findMany({ where: { userId, marketDate: { lte: throughDate } } }),
    tx.dividendEvent.findMany({ where: { userId, marketDate: { lte: throughDate }, kind: "CASH" } }),
  ])
  let cash = new Decimal(0)
  for (const flow of flows) {
    cash = flow.kind === "DEPOSIT" ? cash.plus(flow.amountUSD.toString()) : cash.minus(flow.amountUSD.toString())
  }
  for (const trade of trades) {
    const gross = new Decimal(trade.priceUSD.toString()).times(trade.quantity.toString())
    cash = trade.kind === "BUY"
      ? cash.minus(gross).minus(trade.commissionUSD.toString())
      : cash.plus(gross).minus(trade.commissionUSD.toString())
  }
  for (const dividend of dividends) cash = cash.plus(dividend.netUSD.toString())
  return cash
}

export async function createCapitalFlow(input: CreateCapitalFlowInput) {
  const amountUSD = storedMoney(input.amountUSD)
  if (!amountUSD.isPositive()) throw new RangeError("amountUSD must be positive")
  const date = asDate(input.marketDate)

  return input.client.$transaction(async (tx) => {
    const existing = await tx.capitalFlow.findUnique({
      where: { userId_idempotencyKey: { userId: input.userId, idempotencyKey: input.idempotencyKey } },
    })
    if (existing) {
      const same = existing.kind === input.kind
        && existing.marketDate.getTime() === date.getTime()
        && equalDecimal(existing.amountUSD.toString(), amountUSD)
        && equalNotes(existing.notes, input.notes)
      if (!same) throw new IdempotencyConflictError("Idempotency key was already used with different input")
      return { created: false, capitalFlow: existing }
    }

    if (input.kind === "WITHDRAWAL") {
      const available = await availableCashUSD(tx, input.userId, date)
      if (available.lt(amountUSD)) throw new InsufficientCashError("Withdrawal exceeds available USD cash")
    }
    const sequence = await nextSequence(tx, input.userId, date)
    const capitalFlow = await tx.capitalFlow.create({ data: {
      userId: input.userId,
      kind: input.kind,
      marketDate: date,
      amountUSD: amountUSD.toFixed(6),
      sequence,
      idempotencyKey: input.idempotencyKey,
      notes: input.notes ?? null,
    } })
    return { created: true, capitalFlow }
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })
}

export async function createLinkedInvestment(input: CreateLinkedInvestmentInput) {
  const contributionUSD = storedMoney(input.contributionUSD)
  const priceUSD = storedPrice(input.priceUSD)
  const quantity = storedQuantity(input.quantity)
  const commissionUSD = storedMoney(input.commissionUSD)
  if (!contributionUSD.isPositive()) throw new RangeError("contributionUSD must be positive")
  if (commissionUSD.isNegative()) throw new RangeError("commissionUSD cannot be negative")
  const expectedContribution = storedMoney(priceUSD.times(quantity).plus(commissionUSD))
  if (!contributionUSD.eq(expectedContribution)) {
    throw new RangeError("contributionUSD must equal priceUSD × quantity + commissionUSD")
  }
  const date = asDate(input.marketDate)
  const symbol = input.symbol.trim().toUpperCase()

  return input.client.$transaction(async (tx) => {
    const existing = await tx.capitalFlow.findUnique({
      where: { userId_idempotencyKey: { userId: input.userId, idempotencyKey: input.idempotencyKey } },
      include: { trade: true },
    })
    if (existing) {
      const trade = existing.trade
      const same = existing.kind === "DEPOSIT"
        && existing.marketDate.getTime() === date.getTime()
        && equalDecimal(existing.amountUSD.toString(), contributionUSD)
        && equalNotes(existing.notes, input.notes)
        && trade?.kind === "BUY"
        && trade.symbol === symbol
        && equalDecimal(trade.priceUSD.toString(), priceUSD)
        && equalDecimal(trade.quantity.toString(), quantity)
        && equalDecimal(trade.commissionUSD.toString(), commissionUSD)
        && equalNotes(trade.notes, input.notes)
      if (!same || !trade) throw new IdempotencyConflictError("Idempotency key was already used with different input")
      return { created: false, capitalFlow: existing, trade }
    }

    const sequence = await nextSequence(tx, input.userId, date)
    const capitalFlow = await tx.capitalFlow.create({ data: {
      userId: input.userId,
      kind: "DEPOSIT",
      marketDate: date,
      amountUSD: contributionUSD.toFixed(6),
      sequence,
      idempotencyKey: input.idempotencyKey,
      notes: input.notes ?? null,
    } })
    const trade = await tx.trade.create({ data: {
      userId: input.userId,
      kind: "BUY",
      symbol,
      marketDate: date,
      priceUSD: priceUSD.toFixed(8),
      quantity: quantity.toFixed(12),
      commissionUSD: commissionUSD.toFixed(6),
      capitalFlowId: capitalFlow.id,
      sequence: sequence + 1,
      notes: input.notes ?? null,
    } })
    return { created: true, capitalFlow, trade }
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })
}

export async function createDividend(input: CreateDividendInput) {
  const netUSD = storedMoney(input.netUSD)
  const grossUSD = input.grossUSD === undefined ? undefined : storedMoney(input.grossUSD)
  const withholdingUSD = input.withholdingUSD === undefined ? undefined : storedMoney(input.withholdingUSD)
  if (!netUSD.isPositive()) throw new RangeError("netUSD must be positive")
  if (grossUSD?.isNegative() || withholdingUSD?.isNegative()) {
    throw new RangeError("Dividend gross and withholding values cannot be negative")
  }
  if (grossUSD && withholdingUSD && !storedMoney(grossUSD.minus(withholdingUSD)).eq(netUSD)) {
    throw new RangeError("netUSD must equal grossUSD − withholdingUSD")
  }
  const reinvestmentPriceUSD = input.reinvestmentPriceUSD === undefined
    ? undefined
    : storedPrice(input.reinvestmentPriceUSD)
  const reinvestedQuantity = input.reinvestedQuantity === undefined
    ? undefined
    : storedQuantity(input.reinvestedQuantity)
  if (input.kind === "DRIP") {
    if (!reinvestmentPriceUSD || !reinvestedQuantity) {
      throw new RangeError("DRIP requires reinvestment price and quantity")
    }
    if (!storedMoney(reinvestmentPriceUSD.times(reinvestedQuantity)).eq(netUSD)) {
      throw new RangeError("DRIP netUSD must equal reinvestmentPriceUSD × reinvestedQuantity")
    }
  } else if (reinvestmentPriceUSD || reinvestedQuantity) {
    throw new RangeError("CASH dividends cannot contain reinvestment fields")
  }
  const date = asDate(input.marketDate)
  const symbol = input.symbol.trim().toUpperCase()

  return input.client.$transaction(async (tx) => {
    const existing = await tx.dividendEvent.findUnique({
      where: { userId_idempotencyKey: { userId: input.userId, idempotencyKey: input.idempotencyKey } },
    })
    if (existing) {
      const optionalEqual = (left: { toString(): string } | null, right: Decimal | undefined) => (
        left === null ? right === undefined : right !== undefined && equalDecimal(left.toString(), right)
      )
      const same = existing.kind === input.kind
        && existing.marketDate.getTime() === date.getTime()
        && existing.symbol === symbol
        && optionalEqual(existing.grossUSD, grossUSD)
        && optionalEqual(existing.withholdingUSD, withholdingUSD)
        && equalDecimal(existing.netUSD.toString(), netUSD)
        && optionalEqual(existing.reinvestmentPriceUSD, reinvestmentPriceUSD)
        && optionalEqual(existing.reinvestedQuantity, reinvestedQuantity)
        && equalNotes(existing.notes, input.notes)
      if (!same) throw new IdempotencyConflictError("Idempotency key was already used with different input")
      return { created: false, dividend: existing }
    }

    const sequence = await nextSequence(tx, input.userId, date)
    const dividend = await tx.dividendEvent.create({ data: {
      userId: input.userId,
      kind: input.kind,
      symbol,
      marketDate: date,
      grossUSD: grossUSD?.toFixed(6),
      withholdingUSD: withholdingUSD?.toFixed(6),
      netUSD: netUSD.toFixed(6),
      reinvestmentPriceUSD: reinvestmentPriceUSD?.toFixed(8),
      reinvestedQuantity: reinvestedQuantity?.toFixed(12),
      sequence,
      idempotencyKey: input.idempotencyKey,
      notes: input.notes ?? null,
    } })
    return { created: true, dividend }
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })
}
