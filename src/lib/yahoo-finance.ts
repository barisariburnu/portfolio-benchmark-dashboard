import { selectObservation } from "../domain/portfolio/quality"
import type { MarketDate } from "../domain/portfolio/types"
import { db } from "./db"
import { ensureObservations } from "../services/market-data/ensure-observations"
import { createPrismaPortfolioRepositories } from "../services/portfolio/prisma-repositories"
import {
  marketHistoryProvider,
  observationRefreshStore,
} from "../services/market-data/runtime"

export interface HistoricalPrice {
  date: MarketDate
  close: number
  source: string
  fetchedAt: string
  freshness: "FRESH" | "STALE"
}

export interface ExchangeRateResult {
  rate: number
  date: MarketDate
  isApproximate: boolean
  source: string
  fetchedAt: string
  freshness: "FRESH" | "STALE"
}

const repositories = createPrismaPortfolioRepositories(db)

function marketDate(value: Date): MarketDate {
  if (Number.isNaN(value.getTime())) throw new TypeError("Invalid market date")
  return value.toISOString().slice(0, 10)
}

function shiftMarketDate(value: MarketDate, days: number): MarketDate {
  const date = new Date(`${value}T00:00:00.000Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return marketDate(date)
}

export async function getHistoricalPrices(
  symbolInput: string,
  start: Date,
  end: Date,
): Promise<HistoricalPrice[]> {
  const symbol = symbolInput.trim().toUpperCase()
  if (!symbol) throw new TypeError("Symbol is required")
  const fromDate = marketDate(start)
  const throughDate = marketDate(end)
  if (fromDate > throughDate) throw new RangeError("Historical price range is invalid")

  await ensureObservations({
    provider: marketHistoryProvider,
    store: observationRefreshStore,
    symbols: [symbol],
    fromDate,
    asOf: throughDate,
  })
  const rows = await repositories.marketData.listMarketObservations(symbol, fromDate, throughDate)
  return rows.flatMap((row) => row.closeUSD === undefined ? [] : [{
    date: row.marketDate,
    close: row.closeUSD.toNumber(),
    source: row.source,
    fetchedAt: row.fetchedAt,
    freshness: row.freshness,
  }])
}

export async function getCurrentPrice(symbolInput: string): Promise<number | null> {
  const requestedDate = marketDate(new Date())
  const rows = await getHistoricalPrices(
    symbolInput,
    new Date(`${shiftMarketDate(requestedDate, -10)}T00:00:00.000Z`),
    new Date(`${requestedDate}T00:00:00.000Z`),
  )
  const selected = selectObservation({
    mode: "VALUATION",
    requestedDate,
    observations: rows.map((row) => ({ ...row, marketDate: row.date })),
    missingCode: "MISSING_PRICE",
    symbol: symbolInput.trim().toUpperCase(),
  })
  return selected.status === "available" ? selected.observation.close : null
}

export async function getExchangeRate(date?: Date): Promise<ExchangeRateResult | null> {
  const requestedDate = marketDate(date ?? new Date())
  const mode = date ? "EVENT" as const : "VALUATION" as const
  const fromDate = mode === "EVENT" ? requestedDate : shiftMarketDate(requestedDate, -10)
  const throughDate = mode === "EVENT" ? shiftMarketDate(requestedDate, 10) : requestedDate

  await ensureObservations({
    provider: marketHistoryProvider,
    store: observationRefreshStore,
    symbols: [],
    fromDate,
    asOf: throughDate,
  })
  const rows = await repositories.marketData.listFxObservations("USDTRY", fromDate, throughDate)
  const selected = selectObservation({
    mode,
    requestedDate,
    observations: rows,
    missingCode: "MISSING_FX",
  })
  if (selected.status === "unavailable") return null

  return {
    rate: selected.observation.rate.toNumber(),
    date: selected.effectiveDate,
    isApproximate: selected.effectiveDate !== requestedDate,
    source: selected.observation.source,
    fetchedAt: selected.observation.fetchedAt,
    freshness: selected.observation.freshness,
  }
}

export async function getMultiplePrices(
  symbols: string[],
): Promise<Record<string, number | null>> {
  const entries = await Promise.all(symbols.map(async (symbol) => [
    symbol,
    await getCurrentPrice(symbol),
  ] as const))
  return Object.fromEntries(entries)
}

export async function getHistoricalExchangeRates(
  start: Date,
  end: Date,
): Promise<HistoricalPrice[]> {
  const fromDate = marketDate(start)
  const throughDate = marketDate(end)
  if (fromDate > throughDate) throw new RangeError("Historical FX range is invalid")
  await ensureObservations({
    provider: marketHistoryProvider,
    store: observationRefreshStore,
    symbols: [],
    fromDate,
    asOf: throughDate,
  })
  const rows = await repositories.marketData.listFxObservations("USDTRY", fromDate, throughDate)
  return rows.map((row) => ({
    date: row.marketDate,
    close: row.rate.toNumber(),
    source: row.source,
    fetchedAt: row.fetchedAt,
    freshness: row.freshness,
  }))
}

export function parseDate(dateString: string): Date {
  const value = new Date(`${dateString}T00:00:00.000Z`)
  if (marketDate(value) !== dateString) throw new TypeError("Invalid market date")
  return value
}
