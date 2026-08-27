import type { FxObservation, MarketObservation } from "@/domain/portfolio/types"
import type {
  ObservationRefreshState,
  ObservationRefreshStore,
} from "@/services/market-data/observation-refresh-store"

export class InMemoryObservationRefreshStore implements ObservationRefreshStore {
  readonly marketWrites: MarketObservation[][] = []
  readonly fxWrites: FxObservation[][] = []
  readonly marketStates = new Map<string, ObservationRefreshState>()
  readonly fxStates = new Map<string, ObservationRefreshState>()

  async marketState(input: { symbol: string; source: string }) {
    return this.marketStates.get(`${input.symbol}|${input.source}`) ?? { rowCount: 0 }
  }

  async fxState(input: { pair: "USDTRY"; source: string }) {
    return this.fxStates.get(`${input.pair}|${input.source}`) ?? { rowCount: 0 }
  }

  async upsertMarketObservations(observations: readonly MarketObservation[]) {
    this.marketWrites.push([...observations])
  }

  async upsertFxObservations(observations: readonly FxObservation[]) {
    this.fxWrites.push([...observations])
  }
}
