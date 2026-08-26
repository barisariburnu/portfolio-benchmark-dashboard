import { describe, expect, it } from "vitest"

import { buildPortfolioAnalysis } from "@/services/portfolio/build-portfolio-analysis"
import type { PortfolioRepositories } from "@/services/portfolio/repositories"
import { goldenPortfolio } from "../../fixtures/golden-portfolio"
import { typedGoldenInput } from "../../helpers/typed-golden-portfolio"

function inMemoryRepositories(): PortfolioRepositories {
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

describe("portfolio analysis orchestration", () => {
  it("combines real portfolio, pure benchmark, dividends, signed comparison, and returns", async () => {
    const response = await buildPortfolioAnalysis({
      userId: goldenPortfolio.userId,
      asOf: goldenPortfolio.asOf,
      repositories: inMemoryRepositories(),
    })

    expect(response.methodVersion).toBe("pure-alternative-v1")
    expect(response.portfolio.valueUSD.toFixed(2)).toBe(goldenPortfolio.expected.valueUSD)
    expect(response.portfolio.netContributedTRY?.toFixed(2)).toBe(goldenPortfolio.expected.netContributedTRY)
    expect(response.dividends.lifetimeNetUSD.toFixed(2)).toBe(goldenPortfolio.expected.dividends.lifetimeNetUSD)
    expect(response.benchmarks[0].valueUSD.toFixed(2)).toBe(goldenPortfolio.expected.benchmark.valueUSD)
    expect(response.benchmarks[0].differenceFromPortfolioUSD.toFixed(2)).toBe(goldenPortfolio.expected.benchmark.differenceFromPortfolioUSD)
    expect(response.portfolio.xirr.status).toBe("available")
    expect(response.benchmarks[0].xirr.status).toBe("available")
    expect(response.qualityIssues.some((issue) => issue.code === "FALLBACK_DATE" && issue.requestedDate === "2025-01-04")).toBe(true)
  })

  it("rejects source events owned by another user", async () => {
    const repositories = inMemoryRepositories()
    const original = repositories.sourceEvents.listForUser
    repositories.sourceEvents.listForUser = async (userId, throughDate) => {
      const events = await original(userId, throughDate)
      return {
        ...events,
        capitalFlows: [{ ...events.capitalFlows[0], userId: "another-user" }, ...events.capitalFlows.slice(1)],
      }
    }

    await expect(buildPortfolioAnalysis({
      userId: goldenPortfolio.userId,
      asOf: goldenPortfolio.asOf,
      repositories,
    })).rejects.toThrow(/ownership/i)
  })
})
