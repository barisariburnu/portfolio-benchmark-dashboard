import { simulatePureBenchmark } from "../../domain/portfolio/benchmark"
import { UnavailableObservationError } from "../../domain/portfolio/observation-error"
import type { MarketDate } from "../../domain/portfolio/types"
import type { ObservationRefreshResult } from "../market-data/observation-refresh-store"
import type { PortfolioRepositories, PortfolioSourceEvents } from "./repositories"

export class BenchmarkProviderError extends Error {}
export class BenchmarkUnavailableError extends Error {}

function firstSourceEventDate(events: PortfolioSourceEvents): MarketDate | undefined {
  return [...events.capitalFlows, ...events.trades, ...events.dividends]
    .map((event) => event.marketDate)
    .sort((left, right) => left.localeCompare(right))[0]
}

function subtractCalendarDays(value: MarketDate, days: number): MarketDate {
  const date = new Date(`${value}T00:00:00.000Z`)
  date.setUTCDate(date.getUTCDate() - days)
  return date.toISOString().slice(0, 10)
}

export async function validateBenchmarkMarketData(input: {
  userId: string
  symbol: string
  asOf: MarketDate
  repositories: PortfolioRepositories
  refresh: (range: {
    symbols: readonly string[]
    fromDate: MarketDate
    asOf: MarketDate
  }) => Promise<ObservationRefreshResult>
}): Promise<void> {
  const events = await input.repositories.sourceEvents.listForUser(input.userId, input.asOf)
  const fromDate = firstSourceEventDate(events) ?? subtractCalendarDays(input.asOf, 10)
  const refreshResult = await input.refresh({
    symbols: [input.symbol],
    fromDate,
    asOf: input.asOf,
  })
  const observations = await input.repositories.marketData.listMarketObservations(
    input.symbol,
    fromDate,
    input.asOf,
  )

  try {
    simulatePureBenchmark({
      symbol: input.symbol,
      displayName: input.symbol,
      asOf: input.asOf,
      capitalFlows: events.capitalFlows,
      trades: events.trades,
      dividends: events.dividends,
      observations,
    })
  } catch (error) {
    if (!(error instanceof UnavailableObservationError)) throw error
    const failure = refreshResult.failures.find((candidate) => (
      candidate.kind === "MARKET" && candidate.subject === input.symbol
    ))
    if (failure?.category === "PROVIDER_ERROR" || failure?.category === "PERSISTENCE_ERROR") {
      throw new BenchmarkProviderError(`${input.symbol} piyasa verisi sağlayıcıdan alınamadı.`)
    }
    throw new BenchmarkUnavailableError(`${input.symbol} için kullanılabilir düzeltilmiş kapanış verisi yok.`)
  }
}
