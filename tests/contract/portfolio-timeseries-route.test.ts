import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  ensure: vi.fn(),
  listEvents: vi.fn(),
  listBenchmarks: vi.fn(),
  listMarket: vi.fn(),
  listFx: vi.fn(),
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
      listFxObservations: mocks.listFx,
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
      mocks.listMarket, mocks.listFx, mocks.buildSeries,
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
      refreshedSymbols: ["BALI", "SPY"], skippedSymbols: [], fxStatus: "refreshed", failures: [],
    })
    mocks.listMarket.mockImplementation(async () => {
      expect(mocks.ensure).toHaveBeenCalledOnce()
      return []
    })
    mocks.listFx.mockImplementation(async () => {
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
    expect(mocks.listFx).toHaveBeenCalledOnce()
  })

  it("rejects an inverted range before hydration or observation reads", async () => {
    const response = await GET(new NextRequest(
      "https://portfolio.example/api/portfolio/timeseries?from=2025-01-04&asOf=2025-01-03",
    ))

    expect(response.status).toBe(422)
    expect(mocks.ensure).not.toHaveBeenCalled()
    expect(mocks.listMarket).not.toHaveBeenCalled()
    expect(mocks.listFx).not.toHaveBeenCalled()
  })

  it("continues from retained observations after a provider refresh failure", async () => {
    mocks.ensure.mockResolvedValue({
      refreshedSymbols: [], skippedSymbols: [], fxStatus: "failed",
      failures: [{ kind: "FX", subject: "USDTRY", category: "PROVIDER_ERROR" }],
    })

    const response = await GET(new NextRequest(
      "https://portfolio.example/api/portfolio/timeseries?asOf=2025-01-03",
    ))

    expect(response.status).toBe(200)
    expect(mocks.buildSeries).toHaveBeenCalledOnce()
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
      error: "Gerekli piyasa veya kur verisi bulunamadı.",
      qualityIssues: [{
        code: "MISSING_PRICE",
        message: "No permitted observation is available for BALI on 2025-01-03",
        requestedDate: "2025-01-03",
        symbol: "BALI",
      }],
    })
  })
})
