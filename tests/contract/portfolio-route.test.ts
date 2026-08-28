import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  build: vi.fn(),
  ensure: vi.fn(),
  yahooClient: { kind: "yahoo-client" },
  historyProvider: { source: "yahoo-finance" },
  refreshStore: { kind: "refresh-store" },
  repositories: { sourceEvents: {}, marketData: {}, benchmarks: {} },
}))

vi.mock("@/lib/auth", () => ({ getUserFromRequest: mocks.getUser }))
vi.mock("@/lib/db", () => ({ db: {} }))
vi.mock("@/services/portfolio/prisma-repositories", () => ({
  createPrismaPortfolioRepositories: () => mocks.repositories,
}))
vi.mock("@/services/portfolio/build-portfolio-analysis", () => ({
  buildPortfolioAnalysis: mocks.build,
}))
vi.mock("@/lib/market-data/yahoo-client", () => ({
  createYahooClient: () => mocks.yahooClient,
}))
vi.mock("@/lib/market-data/yahoo-provider", () => ({
  createYahooMarketHistoryProvider: () => mocks.historyProvider,
}))
vi.mock("@/services/market-data/prisma-observation-refresh-store", () => ({
  createPrismaObservationRefreshStore: () => mocks.refreshStore,
}))
vi.mock("@/services/market-data/ensure-observations", () => ({
  ensureObservations: mocks.ensure,
}))

import { GET } from "@/app/api/portfolio/route"
import { money } from "@/domain/portfolio/money"
import { UnavailableObservationError } from "@/domain/portfolio/observation-error"
import { goldenPortfolio } from "../fixtures/golden-portfolio"
import { createGoldenRepositories } from "../helpers/golden-repositories"

describe("GET /api/portfolio", () => {
  beforeEach(() => {
    mocks.getUser.mockReset()
    mocks.build.mockReset()
    mocks.ensure.mockReset()
  })

  it("requires an authenticated database-backed session", async () => {
    mocks.getUser.mockResolvedValue(null)
    const response = await GET(new NextRequest("https://portfolio.example/api/portfolio"))
    expect(response.status).toBe(401)
    expect(mocks.build).not.toHaveBeenCalled()
  })

  it("returns exact decimals as JSON strings", async () => {
    mocks.getUser.mockResolvedValue({ userId: "user-1", username: "owner" })
    mocks.build.mockResolvedValue({
      asOf: "2025-12-31",
      methodVersion: "pure-alternative-v1",
      portfolio: { valueUSD: money("1234.567890"), netContributedUSD: money("1000") },
      benchmarks: [{ symbol: "VTI", valueUSD: money("1200.123456") }],
      dividends: { lifetimeNetUSD: money("42.500000") },
      qualityIssues: [],
    })

    const response = await GET(new NextRequest("https://portfolio.example/api/portfolio?asOf=2025-12-31"))
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({
      asOf: "2025-12-31",
      portfolio: { valueUSD: "1234.56789", netContributedUSD: "1000" },
      benchmarks: [{ symbol: "VTI", valueUSD: "1200.123456" }],
      dividends: { lifetimeNetUSD: "42.5" },
    })
    expect(mocks.build).toHaveBeenCalledWith(expect.objectContaining({
      userId: "user-1",
      asOf: "2025-12-31",
      repositories: mocks.repositories,
      hydrateObservations: expect.any(Function),
    }))
  })

  it("hydrates discovered symbols before reading fully attributed observations", async () => {
    mocks.getUser.mockResolvedValue({ userId: goldenPortfolio.userId, username: "owner" })
    mocks.ensure.mockResolvedValue({
      refreshedSymbols: [],
      skippedSymbols: ["AAPL", "MSFT", "VTI"],
      failures: [],
    })
    const repositories = createGoldenRepositories()
    const originalMarket = repositories.marketData.listMarketObservations
    repositories.marketData.listMarketObservations = async (...args) => {
      expect(mocks.ensure).toHaveBeenCalledOnce()
      const rows = await originalMarket(...args)
      for (const row of rows) {
        expect(row).toEqual(expect.objectContaining({
          symbol: expect.any(String),
          marketDate: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
          source: expect.any(String),
          fetchedAt: expect.any(String),
          freshness: expect.stringMatching(/^(FRESH|STALE)$/),
        }))
      }
      return rows
    }
    mocks.repositories.sourceEvents = repositories.sourceEvents
    mocks.repositories.marketData = repositories.marketData
    mocks.repositories.benchmarks = repositories.benchmarks
    const actual = await vi.importActual<typeof import("@/services/portfolio/build-portfolio-analysis")>(
      "@/services/portfolio/build-portfolio-analysis",
    )
    mocks.build.mockImplementation(actual.buildPortfolioAnalysis)

    const response = await GET(new NextRequest(
      `https://portfolio.example/api/portfolio?asOf=${goldenPortfolio.asOf}`,
    ))

    expect(response.status).toBe(200)
    expect(mocks.ensure).toHaveBeenCalledWith({
      provider: mocks.historyProvider,
      store: mocks.refreshStore,
      symbols: ["AAPL", "MSFT", "VTI"],
      fromDate: "2024-01-02",
      asOf: goldenPortfolio.asOf,
    })
  })

  it("returns HTTP 200 with real portfolio data and an explicit unavailable benchmark", async () => {
    mocks.getUser.mockResolvedValue({ userId: goldenPortfolio.userId, username: "owner" })
    mocks.ensure.mockResolvedValue({
      refreshedSymbols: [],
      skippedSymbols: ["AAPL", "MISSING", "MSFT", "VTI"],
      failures: [],
    })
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
    mocks.repositories.sourceEvents = repositories.sourceEvents
    mocks.repositories.marketData = repositories.marketData
    mocks.repositories.benchmarks = repositories.benchmarks
    const actual = await vi.importActual<typeof import("@/services/portfolio/build-portfolio-analysis")>(
      "@/services/portfolio/build-portfolio-analysis",
    )
    mocks.build.mockImplementation(actual.buildPortfolioAnalysis)

    const response = await GET(new NextRequest(
      `https://portfolio.example/api/portfolio?asOf=${goldenPortfolio.asOf}`,
    ))
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.portfolio.valueUSD).toBe("2052")
    expect(body.benchmarks).toEqual([
      expect.objectContaining({
        id: "benchmark-missing",
        status: "unavailable",
        symbol: "MISSING",
        qualityIssues: [expect.objectContaining({
          code: "UNSUPPORTED_TOTAL_RETURN",
          requestedDate: "2024-01-02",
          symbol: "MISSING",
        })],
      }),
      expect.objectContaining({ status: "available", symbol: "VTI" }),
    ])
  })

  it("continues from retained observations when the provider refresh fails", async () => {
    mocks.getUser.mockResolvedValue({ userId: "user-1", username: "owner" })
    mocks.ensure.mockResolvedValue({
      refreshedSymbols: [], skippedSymbols: [],
      failures: [{ kind: "MARKET", subject: "BALI", category: "PROVIDER_ERROR" }],
    })
    mocks.build.mockImplementation(async (input) => {
      await input.hydrateObservations({
        symbols: ["BALI"], fromDate: "2025-01-02", asOf: "2025-12-31",
      })
      return {
        asOf: "2025-12-31", methodVersion: "pure-alternative-v1",
        portfolio: { valueUSD: money("100") }, benchmarks: [],
        dividends: { lifetimeNetUSD: money("0") }, qualityIssues: [],
      }
    })

    const response = await GET(new NextRequest(
      "https://portfolio.example/api/portfolio?asOf=2025-12-31",
    ))

    expect(response.status).toBe(200)
    expect(mocks.ensure).toHaveBeenCalledOnce()
  })

  it("returns sanitized structured issues for unavailable observations", async () => {
    mocks.getUser.mockResolvedValue({ userId: "user-1", username: "owner" })
    mocks.ensure.mockResolvedValue({
      refreshedSymbols: [], skippedSymbols: [],
      failures: [{ kind: "MARKET", subject: "BALI", category: "PROVIDER_ERROR" }],
    })
    mocks.build.mockImplementation(async (input) => {
      await input.hydrateObservations({
        symbols: ["BALI"], fromDate: "2025-01-02", asOf: "2025-12-31",
      })
      throw new UnavailableObservationError([{
        code: "MISSING_PRICE",
        message: "No permitted observation is available for BALI on 2025-12-31",
        requestedDate: "2025-12-31",
        symbol: "BALI",
      }])
    })

    const response = await GET(new NextRequest(
      "https://portfolio.example/api/portfolio?asOf=2025-12-31",
    ))

    expect(response.status).toBe(422)
    expect(mocks.ensure).toHaveBeenCalledOnce()
    expect(await response.json()).toEqual({
      error: "Gerekli piyasa verisi bulunamadı.",
      qualityIssues: [{
        code: "MISSING_PRICE",
        message: "No permitted observation is available for BALI on 2025-12-31",
        requestedDate: "2025-12-31",
        symbol: "BALI",
      }],
    })
  })

  it("rejects invalid calendar dates before running analysis", async () => {
    mocks.getUser.mockResolvedValue({ userId: "user-1", username: "owner" })
    const response = await GET(new NextRequest("https://portfolio.example/api/portfolio?asOf=2025-02-30"))
    expect(response.status).toBe(422)
    expect(await response.json()).toEqual({
      error: "asOf geçerli bir YYYY-MM-DD tarihi olmalıdır.",
    })
    expect(mocks.build).not.toHaveBeenCalled()
  })
})
