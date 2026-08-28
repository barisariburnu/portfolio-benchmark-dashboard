import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  ensure: vi.fn(),
  listEvents: vi.fn(),
  listBenchmarks: vi.fn(),
  listMarket: vi.fn(),
  buildSeries: vi.fn(),
  yahooClient: { kind: "yahoo-client" },
  historyProvider: { source: "yahoo-finance" },
  refreshStore: { kind: "refresh-store" },
}))

vi.mock("@/lib/auth", () => ({ getUserFromRequest: mocks.getUser }))
vi.mock("@/lib/db", () => ({ db: {} }))
vi.mock("@/services/portfolio/prisma-repositories", () => ({
  createPrismaPortfolioRepositories: () => ({
    sourceEvents: { listForUser: mocks.listEvents },
    benchmarks: { listForUser: mocks.listBenchmarks },
    marketData: {
      listMarketObservations: mocks.listMarket,
    },
  }),
}))
vi.mock("@/services/portfolio/build-performance-series", () => ({
  buildPerformanceSeries: mocks.buildSeries,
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

import { GET } from "@/app/api/portfolio/timeseries/route"
import { UnavailableObservationError } from "@/domain/portfolio/observation-error"

describe("GET /api/portfolio/timeseries", () => {
  beforeEach(() => {
    for (const mock of [
      mocks.getUser, mocks.ensure, mocks.listEvents, mocks.listBenchmarks,
      mocks.listMarket, mocks.buildSeries,
    ]) mock.mockReset()

    mocks.getUser.mockResolvedValue({ userId: "user-1", username: "owner" })
    mocks.listEvents.mockResolvedValue({
      capitalFlows: [{
        eventType: "CAPITAL_FLOW", id: "flow-1", userId: "user-1", kind: "DEPOSIT",
        marketDate: "2025-01-02", amountUSD: { toString: () => "100" }, sequence: 1,
      }],
      trades: [{
        eventType: "TRADE", id: "trade-1", userId: "user-1", kind: "BUY", symbol: "bali",
        marketDate: "2025-01-02", priceUSD: { toString: () => "10" },
        quantity: { toString: () => "10" }, commissionUSD: { toString: () => "0" }, sequence: 2,
      }],
      dividends: [],
    })
    mocks.listBenchmarks.mockResolvedValue([{
      id: "benchmark-spy", userId: "user-1", symbol: "spy", displayName: "S&P 500",
      sortOrder: 0, methodologyVersion: "pure-adjusted-close",
    }])
    mocks.ensure.mockResolvedValue({
      refreshedSymbols: ["BALI", "SPY"], skippedSymbols: [], failures: [],
    })
    mocks.listMarket.mockImplementation(async () => {
      expect(mocks.ensure).toHaveBeenCalledOnce()
      return []
    })
    mocks.buildSeries.mockReturnValue({
      points: [], markers: [], portfolioTwr: { status: "unavailable", reason: "fixture" },
      benchmarkTwrs: {}, qualityIssues: [],
    })
  })

  it("hydrates the requested event range before reading observations", async () => {
    const response = await GET(new NextRequest(
      "https://portfolio.example/api/portfolio/timeseries?asOf=2025-01-03",
    ))

    expect(response.status).toBe(200)
    expect(mocks.ensure).toHaveBeenCalledWith({
      provider: mocks.historyProvider,
      store: mocks.refreshStore,
      symbols: ["BALI", "SPY"],
      fromDate: "2025-01-02",
      asOf: "2025-01-03",
    })
    expect(mocks.listMarket).toHaveBeenCalledTimes(2)
  })

  it("rejects an inverted range before hydration or observation reads", async () => {
    const response = await GET(new NextRequest(
      "https://portfolio.example/api/portfolio/timeseries?from=2025-01-04&asOf=2025-01-03",
    ))

    expect(response.status).toBe(422)
    expect(mocks.ensure).not.toHaveBeenCalled()
    expect(mocks.listMarket).not.toHaveBeenCalled()
  })

  it("continues from retained observations after a provider refresh failure", async () => {
    mocks.ensure.mockResolvedValue({
      refreshedSymbols: [], skippedSymbols: [],
      failures: [{ kind: "MARKET", subject: "BALI", category: "PROVIDER_ERROR" }],
    })

    const response = await GET(new NextRequest(
      "https://portfolio.example/api/portfolio/timeseries?asOf=2025-01-03",
    ))

    expect(response.status).toBe(200)
    expect(mocks.buildSeries).toHaveBeenCalledOnce()
  })

  it("returns per-definition typed issues when provider refresh fails with a zero cache", async () => {
    const actual = await vi.importActual<
      typeof import("@/services/portfolio/build-performance-series")
    >("@/services/portfolio/build-performance-series")
    mocks.buildSeries.mockImplementation(actual.buildPerformanceSeries)
    mocks.listBenchmarks.mockResolvedValue([
      {
        id: "benchmark-spy", userId: "user-1", symbol: "SPY", displayName: "S&P 500",
        sortOrder: 0, methodologyVersion: "pure-adjusted-close",
      },
      {
        id: "benchmark-qqq", userId: "user-1", symbol: "QQQ", displayName: "Nasdaq 100",
        sortOrder: 1, methodologyVersion: "pure-adjusted-close",
      },
    ])
    mocks.ensure.mockResolvedValue({
      refreshedSymbols: [],
      skippedSymbols: [],
      failures: [
        { kind: "MARKET", subject: "SPY", category: "PROVIDER_ERROR" },
        { kind: "MARKET", subject: "QQQ", category: "EMPTY_RESPONSE" },
      ],
    })
    mocks.listMarket.mockResolvedValue([])

    const response = await GET(new NextRequest(
      "https://portfolio.example/api/portfolio/timeseries?asOf=2025-01-03",
    ))
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.points).toHaveLength(1)
    expect(body.points[0]).toMatchObject({
      marketDate: "2025-01-03",
      benchmarks: {
        SPY: {
          status: "unavailable",
          qualityIssues: [{
            code: "MISSING_PRICE",
            requestedDate: "2025-01-03",
            symbol: "SPY",
          }],
        },
        QQQ: {
          status: "unavailable",
          qualityIssues: [{
            code: "UNSUPPORTED_TOTAL_RETURN",
            requestedDate: "2025-01-03",
            symbol: "QQQ",
          }],
        },
      },
    })
    expect(body.qualityIssues).toEqual(expect.arrayContaining([
      expect.objectContaining({
        code: "MISSING_PRICE",
        requestedDate: "2025-01-03",
        symbol: "SPY",
      }),
      expect.objectContaining({
        code: "UNSUPPORTED_TOTAL_RETURN",
        requestedDate: "2025-01-03",
        symbol: "QQQ",
      }),
    ]))
  })

  it("returns sanitized structured issues for unavailable observations", async () => {
    mocks.buildSeries.mockImplementation(() => {
      throw new UnavailableObservationError([{
        code: "MISSING_PRICE",
        message: "No permitted observation is available for BALI on 2025-01-03",
        requestedDate: "2025-01-03",
        symbol: "BALI",
      }])
    })

    const response = await GET(new NextRequest(
      "https://portfolio.example/api/portfolio/timeseries?asOf=2025-01-03",
    ))

    expect(response.status).toBe(422)
    expect(await response.json()).toEqual({
      error: "Gerekli piyasa verisi bulunamadı.",
      qualityIssues: [{
        code: "MISSING_PRICE",
        message: "No permitted observation is available for BALI on 2025-01-03",
        requestedDate: "2025-01-03",
        symbol: "BALI",
      }],
    })
  })
})
