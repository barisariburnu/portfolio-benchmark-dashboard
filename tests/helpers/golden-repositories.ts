import type { PortfolioRepositories } from "@/services/portfolio/repositories"
import { goldenPortfolio } from "../fixtures/golden-portfolio"
import { typedGoldenInput } from "./typed-golden-portfolio"

export function createGoldenRepositories(): PortfolioRepositories {
  const input = typedGoldenInput()
  return {
    sourceEvents: {
      async listForUser() {
        return {
          capitalFlows: input.capitalFlows,
          trades: input.trades,
          dividends: input.dividends,
        }
      },
    },
    marketData: {
      async listMarketObservations(symbol, fromDate, throughDate) {
        return input.marketObservations.filter((observation) => (
          observation.symbol === symbol
          && observation.marketDate >= fromDate
          && observation.marketDate <= throughDate
        ))
      },
      async listFxObservations(_pair, fromDate, throughDate) {
        return input.fxObservations.filter((observation) => (
          observation.marketDate >= fromDate && observation.marketDate <= throughDate
        ))
      },
    },
    benchmarks: {
      async listForUser() {
        return [{
          id: "benchmark-vti",
          userId: goldenPortfolio.userId,
          symbol: "VTI",
          displayName: "Total US Market",
          sortOrder: 1,
          methodologyVersion: "pure-adjusted-close" as const,
        }]
      },
    },
  }
}
