import { expectTypeOf, it } from "vitest"

import type { MarketHistoryProvider } from "@/lib/market-data/types"
import type { ObservationRefreshStore } from "@/services/market-data/observation-refresh-store"
import { InMemoryObservationRefreshStore } from "../../../helpers/observation-refresh-store"

it("keeps provider and persistence contracts replaceable in deterministic tests", () => {
  expectTypeOf<InMemoryObservationRefreshStore>().toMatchTypeOf<ObservationRefreshStore>()
  expectTypeOf<MarketHistoryProvider["source"]>().toEqualTypeOf<string>()
})
