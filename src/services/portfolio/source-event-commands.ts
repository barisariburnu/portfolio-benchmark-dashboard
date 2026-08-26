import { Prisma, type PrismaClient } from "@prisma/client"
import Decimal from "decimal.js"

import { storedMoney, storedPrice, storedQuantity } from "../../domain/portfolio/money"
import type { MarketDate } from "../../domain/portfolio/types"

export class IdempotencyConflictError extends Error {}
export class InsufficientCashError extends Error {}
export class InsufficientQuantityError extends Error {}
export class SourceEventNotFoundError extends Error {}
export class ReversalConflictError extends Error {}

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

export interface CreateSaleInput {
  client: PrismaClient
  userId: string
  marketDate: MarketDate
  symbol: string
  priceUSD: string
  quantity: string
  commissionUSD: string
  idempotencyKey: string
  notes?: string
}

export interface ReverseSourceEventInput {
  client: PrismaClient
  userId: string
  eventId: string
  reason: string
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
    tx.capitalFlow.findMany({ where: { userId, marketDate: { lte: throughDate }, reversedAt: null } }),
    tx.trade.findMany({ where: { userId, marketDate: { lte: throughDate }, reversedAt: null } }),
    tx.dividendEvent.findMany({ where: { userId, marketDate: { lte: throughDate }, kind: "CASH", reversedAt: null } }),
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

async function availableQuantity(
  tx: Prisma.TransactionClient,
  userId: string,
  symbol: string,
  throughDate: Date,
): Promise<Decimal> {
  const [trades, drips] = await Promise.all([
    tx.trade.findMany({ where: { userId, symbol, marketDate: { lte: throughDate }, reversedAt: null } }),
    tx.dividendEvent.findMany({ where: { userId, symbol, kind: "DRIP", marketDate: { lte: throughDate }, reversedAt: null } }),
  ])
  let quantity = new Decimal(0)
  for (const trade of trades) {
    quantity = trade.kind === "BUY"
      ? quantity.plus(trade.quantity.toString())
      : quantity.minus(trade.quantity.toString())
  }
  for (const drip of drips) quantity = quantity.plus(drip.reinvestedQuantity?.toString() ?? 0)
  return quantity
}

async function assertLedgerValidAfterExcluding(
  tx: Prisma.TransactionClient,
  userId: string,
  excludedIds: ReadonlySet<string>,
): Promise<void> {
  const [flows, trades, dividends] = await Promise.all([
    tx.capitalFlow.findMany({ where: { userId, reversedAt: null } }),
    tx.trade.findMany({ where: { userId, reversedAt: null } }),
    tx.dividendEvent.findMany({ where: { userId, reversedAt: null } }),
  ])
  const events = [
    ...flows.map((event) => ({ eventType: "FLOW" as const, event })),
    ...trades.map((event) => ({ eventType: "TRADE" as const, event })),
    ...dividends.map((event) => ({ eventType: "DIVIDEND" as const, event })),
  ].filter(({ event }) => !excludedIds.has(event.id)).sort((left, right) => (
    left.event.marketDate.getTime() - right.event.marketDate.getTime()
    || left.event.sequence - right.event.sequence
    || left.event.id.localeCompare(right.event.id)
  ))
  let cash = new Decimal(0)
  const quantities = new Map<string, Decimal>()

  for (const item of events) {
    if (item.eventType === "FLOW") {
      cash = item.event.kind === "DEPOSIT"
        ? cash.plus(item.event.amountUSD.toString())
        : cash.minus(item.event.amountUSD.toString())
    } else if (item.eventType === "TRADE") {
      const gross = new Decimal(item.event.priceUSD.toString()).times(item.event.quantity.toString())
      const held = quantities.get(item.event.symbol) ?? new Decimal(0)
      if (item.event.kind === "BUY") {
        cash = cash.minus(gross).minus(item.event.commissionUSD.toString())
        quantities.set(item.event.symbol, held.plus(item.event.quantity.toString()))
      } else {
        const remaining = held.minus(item.event.quantity.toString())
        if (remaining.isNegative()) throw new ReversalConflictError("Reversal would make a later sale exceed available shares")
        quantities.set(item.event.symbol, remaining)
        cash = cash.plus(gross).minus(item.event.commissionUSD.toString())
      }
    } else if (item.event.kind === "CASH") {
      cash = cash.plus(item.event.netUSD.toString())
    } else {
      const held = quantities.get(item.event.symbol) ?? new Decimal(0)
      quantities.set(item.event.symbol, held.plus(item.event.reinvestedQuantity?.toString() ?? 0))
    }
    if (cash.isNegative()) throw new ReversalConflictError("Reversal would make a later cash event exceed available USD cash")
  }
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
      idempotencyKey: input.idempotencyKey,
      notes: input.notes ?? null,
    } })
    return { created: true, capitalFlow, trade }
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })
}

export async function createSale(input: CreateSaleInput) {
  const priceUSD = storedPrice(input.priceUSD)
  const quantity = storedQuantity(input.quantity)
  const commissionUSD = storedMoney(input.commissionUSD)
  if (commissionUSD.isNegative()) throw new RangeError("commissionUSD cannot be negative")
  const symbol = input.symbol.trim().toUpperCase()
  if (!symbol) throw new RangeError("symbol is required")
  const date = asDate(input.marketDate)

  return input.client.$transaction(async (tx) => {
    const existing = await tx.trade.findUnique({
      where: { userId_idempotencyKey: { userId: input.userId, idempotencyKey: input.idempotencyKey } },
    })
    if (existing) {
      const same = existing.kind === "SELL"
        && existing.marketDate.getTime() === date.getTime()
        && existing.symbol === symbol
        && equalDecimal(existing.priceUSD.toString(), priceUSD)
        && equalDecimal(existing.quantity.toString(), quantity)
        && equalDecimal(existing.commissionUSD.toString(), commissionUSD)
        && equalNotes(existing.notes, input.notes)
      if (!same) throw new IdempotencyConflictError("Idempotency key was already used with different input")
      return { created: false, trade: existing }
    }

    const available = await availableQuantity(tx, input.userId, symbol, date)
    if (available.lt(quantity)) throw new InsufficientQuantityError("Sale exceeds available share quantity")
    const sequence = await nextSequence(tx, input.userId, date)
    const trade = await tx.trade.create({ data: {
      userId: input.userId,
      kind: "SELL",
      symbol,
      marketDate: date,
      priceUSD: priceUSD.toFixed(8),
      quantity: quantity.toFixed(12),
      commissionUSD: commissionUSD.toFixed(6),
      sequence,
      idempotencyKey: input.idempotencyKey,
      notes: input.notes ?? null,
    } })
    return { created: true, trade }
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

export async function reverseSourceEvent(input: ReverseSourceEventInput) {
  const reason = input.reason.trim()
  if (reason.length < 3 || reason.length > 1000) throw new RangeError("Reversal reason must be between 3 and 1000 characters")

  return input.client.$transaction(async (tx) => {
    const [capitalFlow, trade, dividend] = await Promise.all([
      tx.capitalFlow.findFirst({ where: { id: input.eventId, userId: input.userId }, include: { trade: true } }),
      tx.trade.findFirst({ where: { id: input.eventId, userId: input.userId }, include: { capitalFlow: true } }),
      tx.dividendEvent.findFirst({ where: { id: input.eventId, userId: input.userId } }),
    ])
    if (!capitalFlow && !trade && !dividend) throw new SourceEventNotFoundError("Source event was not found")

    const flowId = capitalFlow?.id ?? trade?.capitalFlowId ?? undefined
    const tradeId = trade?.id ?? capitalFlow?.trade?.id ?? undefined
    const dividendId = dividend?.id
    const reversedIds = [flowId, tradeId, dividendId].filter((id): id is string => Boolean(id))
    const alreadyReversed = [capitalFlow, trade, dividend]
      .filter((event) => event !== null)
      .every((event) => event?.reversedAt !== null)
    if (alreadyReversed) return { reversed: false, reversedIds }

    await assertLedgerValidAfterExcluding(tx, input.userId, new Set(reversedIds))
    const reversedAt = new Date()
    if (flowId) await tx.capitalFlow.updateMany({
      where: { id: flowId, userId: input.userId, reversedAt: null },
      data: { reversedAt, reversalReason: reason },
    })
    if (tradeId) await tx.trade.updateMany({
      where: { id: tradeId, userId: input.userId, reversedAt: null },
      data: { reversedAt, reversalReason: reason },
    })
    if (dividendId) await tx.dividendEvent.updateMany({
      where: { id: dividendId, userId: input.userId, reversedAt: null },
      data: { reversedAt, reversalReason: reason },
    })
    return { reversed: true, reversedIds, reversedAt }
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })
}
