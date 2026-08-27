import type { ObservationFreshness } from "../../domain/portfolio/quality"
import type {
  FxObservation,
  MarketDate,
  MarketObservation,
} from "../../domain/portfolio/types"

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

export interface YahooChartQuote {
  date: Date
  high: number | null
  low: number | null
  open: number | null
  close: number | null
  volume: number | null
  adjclose?: number | null
}

export interface YahooChartResult {
  meta: {
    currency: string
    symbol: string
    exchangeName: string
    instrumentType: string
    firstTradeDate: Date | null
    regularMarketTime: Date
    gmtoffset: number
    timezone: string
    exchangeTimezoneName: string
    regularMarketPrice: number
    priceHint: number
    currentTradingPeriod: {
      pre: { timezone: string; start: Date; end: Date; gmtoffset: number }
      regular: { timezone: string; start: Date; end: Date; gmtoffset: number }
      post: { timezone: string; start: Date; end: Date; gmtoffset: number }
    }
    dataGranularity: string
    range: string
    validRanges: readonly string[]
  }
  quotes: readonly YahooChartQuote[]
}

export interface MarketHistoryProvider {
  readonly source: string
  marketHistory(input: {
    symbol: string
    fromDate: MarketDate
    throughDate: MarketDate
    fetchedAt: string
  }): Promise<readonly MarketObservation[]>
  fxHistory(input: {
    pair: "USDTRY"
    fromDate: MarketDate
    throughDate: MarketDate
    fetchedAt: string
  }): Promise<readonly FxObservation[]>
}
