import { price } from "../../domain/portfolio/money"
import type { MarketObservation } from "../../domain/portfolio/types"
import type { MapYahooHistoricalRowsInput } from "./types"

function toMarketDate(value: Date | string): string {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) throw new TypeError("Yahoo row contains an invalid date")
    return value.toISOString().slice(0, 10)
  }

  const marketDate = value.slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(marketDate)) {
    throw new TypeError(`Yahoo row contains an invalid date: ${value}`)
  }
  return marketDate
}

export function mapYahooHistoricalRows(
  input: MapYahooHistoricalRowsInput,
): MarketObservation[] {
  const symbol = input.symbol.trim().toUpperCase()
  if (!symbol) throw new TypeError("Symbol is required")

  return input.rows.flatMap((row) => {
    if (row.close === null && (row.adjClose === null || row.adjClose === undefined)) {
      return []
    }

    return [{
      symbol,
      marketDate: toMarketDate(row.date),
      ...(row.close === null ? {} : { closeUSD: price(row.close) }),
      ...(row.adjClose === null || row.adjClose === undefined
        ? {}
        : { adjustedCloseUSD: price(row.adjClose) }),
      source: "yahoo-finance",
      fetchedAt: input.fetchedAt,
      freshness: input.freshness ?? "FRESH",
    }]
  })
}
