import { describe, expect, it } from "vitest"

import { buildPortfolioAnalysis } from "@/services/portfolio/build-portfolio-analysis"
import { goldenPortfolio } from "../../fixtures/golden-portfolio"
import { createGoldenRepositories } from "../../helpers/golden-repositories"

describe("portfolio analysis orchestration", () => {
  it("combines real portfolio, pure benchmark, dividends, signed comparison, and returns", async () => {
    const response = await buildPortfolioAnalysis({
      userId: goldenPortfolio.userId,
      asOf: goldenPortfolio.asOf,
      repositories: createGoldenRepositories(),
    })

    expect(response.methodVersion).toBe("pure-alternative-v1")
    expect(response.portfolio.valueUSD.toFixed(2)).toBe(goldenPortfolio.expected.valueUSD)
    expect(response.portfolio.netContributedTRY?.toFixed(2)).toBe(goldenPortfolio.expected.netContributedTRY)
    expect(response.portfolio.simpleReturnTRY?.status).toBe("available")
    if (response.portfolio.simpleReturnTRY?.status === "available") {
      expect(response.portfolio.simpleReturnTRY.value.toFixed(2)).toBe(goldenPortfolio.expected.simpleReturnTRYPercent)
    }
    expect(response.dividends.lifetimeNetUSD.toFixed(2)).toBe(goldenPortfolio.expected.dividends.lifetimeNetUSD)
    expect(response.benchmarks[0].valueUSD.toFixed(2)).toBe(goldenPortfolio.expected.benchmark.valueUSD)
    expect(response.benchmarks[0].valueTRY?.toFixed(2)).toBe("83305.79")
    expect(response.benchmarks[0].differenceFromPortfolioUSD.toFixed(2)).toBe(goldenPortfolio.expected.benchmark.differenceFromPortfolioUSD)
    expect(response.benchmarks[0].differenceFromPortfolioTRY?.toFixed(2)).toBe("2878.21")
    expect(response.portfolio.xirr.status).toBe("available")
    expect(response.benchmarks[0].xirr.status).toBe("available")
    expect(response.qualityIssues.some((issue) => issue.code === "FALLBACK_DATE" && issue.requestedDate === "2025-01-04")).toBe(true)
  })

  it("rejects source events owned by another user", async () => {
    const repositories = createGoldenRepositories()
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
