import Decimal from "decimal.js"

import { storedPrice, storedQuantity } from "./money"
import type { DividendEvent, PositionLot, Trade } from "./types"

export class OversellError extends RangeError {
  readonly symbol: string
  readonly requestedQuantity: string
  readonly availableQuantity: string

  constructor(symbol: string, requestedQuantity: string, availableQuantity: string) {
    super(`Cannot sell ${requestedQuantity} ${symbol}; only ${availableQuantity} is available`)
    this.name = "OversellError"
    this.symbol = symbol
    this.requestedQuantity = requestedQuantity
    this.availableQuantity = availableQuantity
  }
}

export interface LotLedger {
  openLots: PositionLot[]
}

type LotEvent = Trade | DividendEvent

function compareEvents(left: LotEvent, right: LotEvent): number {
  return left.marketDate.localeCompare(right.marketDate)
    || left.sequence - right.sequence
    || left.id.localeCompare(right.id)
}

function createLot(event: Trade | DividendEvent): PositionLot | undefined {
  if (event.eventType === "TRADE") {
    if (event.kind !== "BUY") return undefined

    return {
      id: `lot-${event.id}`,
      sourceEventId: event.id,
      symbol: event.symbol,
      openedOn: event.marketDate,
      originalQuantity: storedQuantity(event.quantity),
      remainingQuantity: storedQuantity(event.quantity),
      unitCostUSD: storedPrice(event.priceUSD),
      kind: "BUY",
    }
  }

  if (event.kind !== "DRIP") return undefined
  if (!event.reinvestedQuantity || !event.reinvestmentPriceUSD) {
    throw new TypeError(`DRIP event ${event.id} requires reinvested quantity and price`)
  }

  return {
    id: `lot-${event.id}`,
    sourceEventId: event.id,
    symbol: event.symbol,
    openedOn: event.marketDate,
    originalQuantity: storedQuantity(event.reinvestedQuantity),
    remainingQuantity: storedQuantity(event.reinvestedQuantity),
    unitCostUSD: storedPrice(event.reinvestmentPriceUSD),
    kind: "DRIP",
  }
}

export function buildLotLedger(events: readonly LotEvent[]): LotLedger {
  const openLots: PositionLot[] = []

  for (const event of [...events].sort(compareEvents)) {
    const lot = createLot(event)
    if (lot) {
      openLots.push(lot)
      continue
    }

    if (event.eventType !== "TRADE" || event.kind !== "SELL") continue

    const symbolLots = openLots.filter((candidate) => candidate.symbol === event.symbol)
    const available = symbolLots.reduce(
      (total, candidate) => total.plus(candidate.remainingQuantity),
      new Decimal(0),
    )

    if (event.quantity.gt(available)) {
      throw new OversellError(event.symbol, event.quantity.toFixed(), available.toFixed())
    }

    let remainingToSell = new Decimal(event.quantity)
    for (const candidate of symbolLots) {
      if (remainingToSell.isZero()) break

      const consumed = Decimal.min(candidate.remainingQuantity, remainingToSell)
      const remaining = candidate.remainingQuantity.minus(consumed)
      remainingToSell = remainingToSell.minus(consumed)

      if (remaining.isZero()) {
        const index = openLots.findIndex((openLot) => openLot.id === candidate.id)
        openLots.splice(index, 1)
      } else {
        candidate.remainingQuantity = storedQuantity(remaining)
      }
    }
  }

  return { openLots }
}
