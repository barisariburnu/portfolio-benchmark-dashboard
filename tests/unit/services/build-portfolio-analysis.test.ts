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
    expect(response.portfolio).not.toHaveProperty("netContributedTRY")
    expect(response.portfolio).not.toHaveProperty("simpleReturnTRY")
    expect(response.dividends.lifetimeNetUSD.toFixed(2)).toBe(goldenPortfolio.expected.dividends.lifetimeNetUSD)
    const primaryBenchmark = response.benchmarks[0]
    expect(primaryBenchmark.status).toBe("available")
    if (primaryBenchmark.status !== "available") throw new Error("Expected available benchmark")
    expect(primaryBenchmark.valueUSD.toFixed(2)).toBe(goldenPortfolio.expected.benchmark.valueUSD)
    expect(primaryBenchmark).not.toHaveProperty("valueTRY")
    expect(primaryBenchmark.differenceFromPortfolioUSD.toFixed(2)).toBe(goldenPortfolio.expected.benchmark.differenceFromPortfolioUSD)
    expect(primaryBenchmark).not.toHaveProperty("differenceFromPortfolioTRY")
    expect(response.portfolio.xirr.status).toBe("available")
    expect(primaryBenchmark.xirr.status).toBe("available")
    expect(response.qualityIssues.some((issue) => issue.code === "FALLBACK_DATE" && issue.requestedDate === "2025-01-04")).toBe(true)
  })

  it("keeps the real portfolio and every configured benchmark when one benchmark observation is unavailable", async () => {
    const repositories = createGoldenRepositories()
    const listDefinitions = repositories.benchmarks.listForUser
    repositories.benchmarks.listForUser = async (userId) => [
      {
        id: "benchmark-missing",
        userId,
        symbol: "MISSING",
        displayName: "Missing benchmark",
        sortOrder: 0,
        methodologyVersion: "pure-adjusted-close",
      },
      ...(await listDefinitions(userId)).map((definition) => ({
        ...definition,
        sortOrder: definition.sortOrder + 1,
      })),
    ]

    const response = await buildPortfolioAnalysis({
      userId: goldenPortfolio.userId,
      asOf: goldenPortfolio.asOf,
      repositories,
    })

    expect(response.portfolio.valueUSD.toFixed(2)).toBe(goldenPortfolio.expected.valueUSD)
    expect(response.dividends.lifetimeNetUSD.toFixed(2)).toBe(
      goldenPortfolio.expected.dividends.lifetimeNetUSD,
    )
    expect(response.benchmarks).toHaveLength(2)
    expect(response.benchmarks[0]).toMatchObject({
      id: "benchmark-missing",
      symbol: "MISSING",
      displayName: "Missing benchmark",
      status: "unavailable",
      qualityIssues: [{
        code: "UNSUPPORTED_TOTAL_RETURN",
        requestedDate: "2024-01-02",
        symbol: "MISSING",
      }],
    })
    expect(response.benchmarks[1]).toMatchObject({
      symbol: "VTI",
      status: "available",
    })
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
