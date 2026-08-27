import type {
  FxObservation,
  MarketDate,
  MarketObservation,
} from "../../domain/portfolio/types"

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
  fxState(input: {
    pair: "USDTRY"
    source: string
    fromDate: MarketDate
    throughDate: MarketDate
  }): Promise<ObservationRefreshState>
  upsertMarketObservations(observations: readonly MarketObservation[]): Promise<void>
  upsertFxObservations(observations: readonly FxObservation[]): Promise<void>
}

export interface ObservationRefreshFailure {
  kind: "MARKET" | "FX"
  subject: string
  category: "PROVIDER_ERROR" | "EMPTY_RESPONSE" | "PERSISTENCE_ERROR"
}

export interface ObservationRefreshResult {
  refreshedSymbols: readonly string[]
  skippedSymbols: readonly string[]
  fxStatus: "refreshed" | "skipped" | "failed"
  failures: readonly ObservationRefreshFailure[]
}
