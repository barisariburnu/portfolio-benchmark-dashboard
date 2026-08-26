import { performance } from "node:perf_hooks"
import { describe, expect, it } from "vitest"

import { buildPortfolioAnalysis } from "@/services/portfolio/build-portfolio-analysis"
import { goldenPortfolio } from "../fixtures/golden-portfolio"
import { createGoldenRepositories } from "../helpers/golden-repositories"

describe("portfolio analysis performance", () => {
  it("builds the complete fixture-backed response in under one second", async () => {
    const startedAt = performance.now()
    const result = await buildPortfolioAnalysis({
      userId: goldenPortfolio.userId,
      asOf: goldenPortfolio.asOf,
      repositories: createGoldenRepositories(),
    })
    const elapsedMilliseconds = performance.now() - startedAt

    expect(result.portfolio.valueUSD.toFixed(2)).toBe(goldenPortfolio.expected.valueUSD)
    expect(result.benchmarks).toHaveLength(1)
    expect(result.dividends.lifetimeNetUSD.toFixed(2)).toBe(goldenPortfolio.expected.dividends.lifetimeNetUSD)
    expect(elapsedMilliseconds).toBeLessThan(1000)
  })
})
