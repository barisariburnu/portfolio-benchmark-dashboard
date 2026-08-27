import { db } from "../../lib/db"
import { createYahooClient } from "../../lib/market-data/yahoo-client"
import { createYahooMarketHistoryProvider } from "../../lib/market-data/yahoo-provider"
import { createPrismaObservationRefreshStore } from "./prisma-observation-refresh-store"

export const marketHistoryProvider = createYahooMarketHistoryProvider(createYahooClient())
export const observationRefreshStore = createPrismaObservationRefreshStore(db)
