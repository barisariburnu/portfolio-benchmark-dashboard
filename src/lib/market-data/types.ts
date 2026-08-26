import type { ObservationFreshness } from "../../domain/portfolio/quality"
import type { MarketObservation } from "../../domain/portfolio/types"

export interface YahooHistoricalRow {
  date: Date | string
  close: number | null
  adjClose?: number | null
}

export interface MapYahooHistoricalRowsInput {
  symbol: string
  fetchedAt: string
  rows: readonly YahooHistoricalRow[]
  freshness?: ObservationFreshness
}

export type ProviderMarketObservation = MarketObservation
