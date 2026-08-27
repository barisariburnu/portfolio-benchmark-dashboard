import { price, storedFxRate } from "../../domain/portfolio/money"
import type {
  FxObservation,
  MarketDate,
  MarketObservation,
} from "../../domain/portfolio/types"
import type { YahooChartClient } from "./yahoo-client"
import type {
  MapYahooHistoricalRowsInput,
  MarketHistoryProvider,
  YahooChartResult,
} from "./types"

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

function toMarketDateInTimeZone(value: Date | string, timeZone: string): MarketDate {
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) throw new TypeError("Yahoo row contains an invalid date")

  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date)
  const component = (type: "year" | "month" | "day") => (
    parts.find((part) => part.type === type)?.value
  )
  const marketDate = `${component("year")}-${component("month")}-${component("day")}`
  assertMarketDate(marketDate, "Yahoo market date")
  return marketDate
}

function assertMarketDate(value: MarketDate, label: string): void {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new TypeError(`${label} must be a YYYY-MM-DD market date`)
  }

  const parsed = new Date(`${value}T00:00:00.000Z`)
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    throw new TypeError(`${label} must be a valid market date`)
  }
}

function nextMarketDate(value: MarketDate): MarketDate {
  const date = new Date(`${value}T00:00:00.000Z`)
  date.setUTCDate(date.getUTCDate() + 1)
  return date.toISOString().slice(0, 10)
}

function normalizeSymbol(value: string): string {
  const symbol = value.trim().toUpperCase()
  if (!symbol) throw new TypeError("Symbol is required")
  return symbol
}

function assertRequestRange(fromDate: MarketDate, throughDate: MarketDate): void {
  assertMarketDate(fromDate, "From date")
  assertMarketDate(throughDate, "Through date")
  if (fromDate > throughDate) throw new RangeError("Market data range is invalid")
}

function assertChartIdentity(
  result: YahooChartResult,
  expectedSymbol: string,
  expectedCurrency: string,
): void {
  if (result.meta.symbol.trim().toUpperCase() !== expectedSymbol) {
    throw new TypeError(`Yahoo returned symbol ${result.meta.symbol} for ${expectedSymbol}`)
  }
  if (result.meta.currency.trim().toUpperCase() !== expectedCurrency) {
    throw new TypeError(
      `Yahoo returned unexpected currency ${result.meta.currency} for ${expectedSymbol}`,
    )
  }
}

function assertUniqueDates(
  rows: readonly { marketDate: MarketDate }[],
  label: string,
): void {
  const dates = new Set<MarketDate>()
  for (const row of rows) {
    if (dates.has(row.marketDate)) {
      throw new TypeError(`Yahoo returned a duplicate market date for ${label}: ${row.marketDate}`)
    }
    dates.add(row.marketDate)
  }
}

function assertWithinRange(
  rows: readonly { marketDate: MarketDate }[],
  fromDate: MarketDate,
  throughDate: MarketDate,
): void {
  for (const row of rows) {
    if (row.marketDate < fromDate || row.marketDate > throughDate) {
      throw new RangeError(`Yahoo returned an observation outside the requested range: ${row.marketDate}`)
    }
  }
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

function chartOptions(fromDate: MarketDate, throughDate: MarketDate) {
  return {
    period1: fromDate,
    period2: nextMarketDate(throughDate),
    interval: "1d" as const,
    return: "array" as const,
  }
}

export function createYahooMarketHistoryProvider(
  client: YahooChartClient,
): MarketHistoryProvider {
  return {
    source: "yahoo-finance",

    async marketHistory(input) {
      assertRequestRange(input.fromDate, input.throughDate)
      const symbol = normalizeSymbol(input.symbol)
      const result = await client.chart(symbol, chartOptions(input.fromDate, input.throughDate))
      assertChartIdentity(result, symbol, "USD")

      const rows = mapYahooHistoricalRows({
        symbol,
        fetchedAt: input.fetchedAt,
        rows: result.quotes.map((quote) => ({
          date: quote.date,
          close: quote.close,
          adjClose: quote.adjclose,
        })),
      }).filter((row) => row.closeUSD !== undefined && row.adjustedCloseUSD !== undefined)
      assertUniqueDates(rows, symbol)
      assertWithinRange(rows, input.fromDate, input.throughDate)
      return rows
    },

    async fxHistory(input) {
      assertRequestRange(input.fromDate, input.throughDate)
      const result = await client.chart("TRY=X", chartOptions(input.fromDate, input.throughDate))
      assertChartIdentity(result, "TRY=X", "TRY")

      const rows: FxObservation[] = result.quotes.flatMap((quote) => {
        if (quote.close === null) return []
        return [{
          pair: input.pair,
          marketDate: toMarketDateInTimeZone(
            quote.date,
            result.meta.exchangeTimezoneName,
          ),
          rate: storedFxRate(quote.close),
          source: "yahoo-finance",
          fetchedAt: input.fetchedAt,
          freshness: "FRESH",
        }]
      })
      assertUniqueDates(rows, input.pair)
      assertWithinRange(rows, input.fromDate, input.throughDate)
      return rows
    },
  }
}
