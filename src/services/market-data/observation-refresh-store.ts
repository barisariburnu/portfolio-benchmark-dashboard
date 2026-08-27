import type { MarketDate, MarketObservation } from "../../domain/portfolio/types"

export interface ObservationRefreshState {
  rowCount: number
  firstMarketDate?: MarketDate
  lastMarketDate?: MarketDate
  lastFetchedAt?: string
}

export interface ObservationRefreshStore {
  marketState(input: {
    symbol: string
    source: string
    fromDate: MarketDate
    throughDate: MarketDate
  }): Promise<ObservationRefreshState>
  upsertMarketObservations(observations: readonly MarketObservation[]): Promise<void>
}

export interface ObservationRefreshFailure {
  kind: "MARKET"
  subject: string
  category: "PROVIDER_ERROR" | "EMPTY_RESPONSE" | "PERSISTENCE_ERROR"
}

export interface ObservationRefreshResult {
  refreshedSymbols: readonly string[]
  skippedSymbols: readonly string[]
  failures: readonly ObservationRefreshFailure[]
}
