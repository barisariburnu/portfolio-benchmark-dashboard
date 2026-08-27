import type {
  BenchmarkDefinition,
  CapitalFlow,
  DividendEvent,
  MarketDate,
  MarketObservation,
  Trade,
} from "../../domain/portfolio/types"

export interface PortfolioSourceEvents {
  capitalFlows: readonly CapitalFlow[]
  trades: readonly Trade[]
  dividends: readonly DividendEvent[]
}

export interface SourceEventRepository {
  listForUser(
    userId: string,
    throughDate: MarketDate,
    options?: { includeReversed?: boolean },
  ): Promise<PortfolioSourceEvents>
}

export interface MarketDataRepository {
  listMarketObservations(
    symbol: string,
    fromDate: MarketDate,
    throughDate: MarketDate,
  ): Promise<readonly MarketObservation[]>
}

export interface BenchmarkDefinitionRepository {
  listForUser(userId: string): Promise<readonly BenchmarkDefinition[]>
}

export interface PortfolioRepositories {
  sourceEvents: SourceEventRepository
  marketData: MarketDataRepository
  benchmarks: BenchmarkDefinitionRepository
}
