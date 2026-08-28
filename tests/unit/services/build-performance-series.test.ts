import { describe, expect, it } from "vitest"

import { money, price, quantity } from "@/domain/portfolio/money"
import type { CapitalFlow, MarketObservation, Trade } from "@/domain/portfolio/types"
import { buildPerformanceSeries } from "@/services/portfolio/build-performance-series"

const capitalFlow: CapitalFlow = {
  eventType: "CAPITAL_FLOW", id: "flow", userId: "user-1", kind: "DEPOSIT",
  marketDate: "2025-01-02", amountUSD: money("101"), linkedTradeId: "buy", sequence: 1,
}
const trade: Trade = {
  eventType: "TRADE", id: "buy", userId: "user-1", kind: "BUY", symbol: "VTI",
  marketDate: "2025-01-02", priceUSD: price("100"), quantity: quantity("1"),
  commissionUSD: money("1"), capitalFlowId: "flow", sequence: 2,
}
const observations: MarketObservation[] = [
  { symbol: "VTI", marketDate: "2025-01-02", closeUSD: price("100"), adjustedCloseUSD: price("100"), source: "fixture", fetchedAt: "2025-01-07T00:00:00Z", freshness: "FRESH" },
  { symbol: "VTI", marketDate: "2025-01-03", closeUSD: price("105"), adjustedCloseUSD: price("105"), source: "fixture", fetchedAt: "2025-01-07T00:00:00Z", freshness: "FRESH" },
  { symbol: "VTI", marketDate: "2025-01-06", closeUSD: price("110"), adjustedCloseUSD: price("110"), source: "fixture", fetchedAt: "2025-01-07T00:00:00Z", freshness: "FRESH" },
]
describe("performance series orchestration", () => {
  it("builds deterministic trading-day values, event markers, and TWR", () => {
    const result = buildPerformanceSeries({
      fromDate: "2025-01-02",
      asOf: "2025-01-06",
      capitalFlows: [capitalFlow],
      trades: [trade],
      dividends: [],
      marketObservations: observations,
      benchmarks: [{ symbol: "VTI", displayName: "VTI" }],
    })

    expect(result.points.map((point) => point.marketDate)).toEqual(["2025-01-02", "2025-01-03", "2025-01-06"])
    expect(result.points.map((point) => point.portfolio.status === "available" ? point.portfolio.valueUSD.toString() : "missing")).toEqual(["100", "105", "110"])
    expect(result.points.every((point) => !("valueTRY" in point.portfolio))).toBe(true)
    const lastBenchmark = result.points.at(-1)?.benchmarks.VTI
    expect(lastBenchmark).not.toHaveProperty("valueTRY")
    expect(result.markers.filter((marker) => marker.marketDate === "2025-01-02").map((marker) => marker.kind)).toEqual(["DEPOSIT", "BUY"])
    expect(result.portfolioTwr.status).toBe("available")
    if (result.portfolioTwr.status === "available") expect(result.portfolioTwr.value.toFixed(8)).toBe("10.00000000")
  })

  it("marks a real value unavailable rather than substituting cost when the permitted price window is exhausted", () => {
    const result = buildPerformanceSeries({
      fromDate: "2025-01-02",
      asOf: "2025-01-20",
      capitalFlows: [capitalFlow],
      trades: [trade],
      dividends: [],
      marketObservations: [
        observations[0],
        { symbol: "VTI", marketDate: "2025-01-20", adjustedCloseUSD: price("120"), source: "fixture", fetchedAt: "2025-01-21T00:00:00Z", freshness: "FRESH" },
      ],
      benchmarks: [{ symbol: "VTI", displayName: "VTI" }],
    })

    expect(result.points.at(-1)?.portfolio.status).toBe("unavailable")
    expect(result.points.at(-1)?.benchmarks.VTI.status).toBe("available")
  })

  it("keeps ordered empty and nonempty performance-series values", () => {
    const result = buildPerformanceSeries({
      fromDate: "2025-01-02",
      asOf: "2025-01-06",
      capitalFlows: [capitalFlow],
      trades: [trade],
      dividends: [],
      marketObservations: observations,
      benchmarks: [
        { symbol: "MISSING", displayName: "Missing" },
        { symbol: "VTI", displayName: "VTI" },
      ],
    })

    expect(result.points.map((point) => ({
      marketDate: point.marketDate,
      missing: point.benchmarks.MISSING.status,
      vti: point.benchmarks.VTI.status,
    }))).toEqual([
      { marketDate: "2025-01-02", missing: "unavailable", vti: "available" },
      { marketDate: "2025-01-03", missing: "unavailable", vti: "available" },
      { marketDate: "2025-01-06", missing: "unavailable", vti: "available" },
    ])
    expect(result.points[0].benchmarks.MISSING).toMatchObject({
      status: "unavailable",
      qualityIssues: [{
        code: "UNSUPPORTED_TOTAL_RETURN",
        requestedDate: "2025-01-02",
        symbol: "MISSING",
      }],
    })
    expect(result.points[0].qualityIssues).toEqual(expect.arrayContaining([
      expect.objectContaining({
        code: "UNSUPPORTED_TOTAL_RETURN",
        requestedDate: "2025-01-02",
        symbol: "MISSING",
      }),
    ]))
    expect(result.qualityIssues).toEqual(expect.arrayContaining([
      expect.objectContaining({
        code: "UNSUPPORTED_TOTAL_RETURN",
        requestedDate: "2025-01-02",
        symbol: "MISSING",
      }),
    ]))
  })

  it("emits typed unavailable benchmark values when refresh fails with no cached dates", () => {
    const result = buildPerformanceSeries({
      fromDate: "2025-01-02",
      asOf: "2025-01-03",
      capitalFlows: [capitalFlow],
      trades: [trade],
      dividends: [],
      marketObservations: [],
      benchmarks: [{ symbol: "MISSING", displayName: "Missing" }],
      benchmarkIssues: [{
        code: "MISSING_PRICE",
        message: "Provider refresh failed before any MISSING observation was cached",
        requestedDate: "2025-01-03",
        symbol: "MISSING",
      }],
    })

    expect(result.points).toHaveLength(1)
    expect(result.points[0]).toMatchObject({
      marketDate: "2025-01-03",
      benchmarks: {
        MISSING: {
          status: "unavailable",
          qualityIssues: [{
            code: "MISSING_PRICE",
            requestedDate: "2025-01-03",
            symbol: "MISSING",
          }],
        },
      },
    })
    expect(result.qualityIssues).toEqual(expect.arrayContaining([
      expect.objectContaining({
        code: "MISSING_PRICE",
        requestedDate: "2025-01-03",
        symbol: "MISSING",
      }),
    ]))
  })
})
