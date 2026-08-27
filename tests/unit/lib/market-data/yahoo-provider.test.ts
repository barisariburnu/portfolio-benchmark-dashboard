import { describe, expect, it, vi } from "vitest"

import {
  createYahooMarketHistoryProvider,
  mapYahooHistoricalRows,
} from "@/lib/market-data/yahoo-provider"
import { yahooChartFixture } from "../../../fixtures/yahoo-chart"

describe("Yahoo historical observation mapping", () => {
  it("keeps raw close and adjusted close as distinct decimal values", () => {
    const observations = mapYahooHistoricalRows({
      symbol: "VTI",
      fetchedAt: "2026-08-26T10:00:00.000Z",
      rows: [
        { date: new Date("2025-01-02T00:00:00.000Z"), close: 103.25, adjClose: 101.5 },
      ],
    })

    expect(observations).toHaveLength(1)
    expect(observations[0].marketDate).toBe("2025-01-02")
    expect(observations[0].closeUSD?.toString()).toBe("103.25")
    expect(observations[0].adjustedCloseUSD?.toString()).toBe("101.5")
    expect(observations[0]).toMatchObject({ source: "yahoo-finance", freshness: "FRESH" })
  })

  it("does not silently substitute raw close when adjusted close is missing", () => {
    const observations = mapYahooHistoricalRows({
      symbol: "VTI",
      fetchedAt: "2026-08-26T10:00:00.000Z",
      rows: [{ date: "2025-01-02", close: 103.25, adjClose: null }],
    })

    expect(observations[0].closeUSD?.toString()).toBe("103.25")
    expect(observations[0].adjustedCloseUSD).toBeUndefined()
  })

  it("drops rows without either usable price and rejects non-positive provider values", () => {
    expect(mapYahooHistoricalRows({
      symbol: "VTI",
      fetchedAt: "2026-08-26T10:00:00.000Z",
      rows: [{ date: "2025-01-02", close: null, adjClose: null }],
    })).toEqual([])

    expect(() => mapYahooHistoricalRows({
      symbol: "VTI",
      fetchedAt: "2026-08-26T10:00:00.000Z",
      rows: [{ date: "2025-01-02", close: 0, adjClose: 10 }],
    })).toThrow(/positive/i)
  })
})

describe("Yahoo daily history provider", () => {
  it("maps raw and adjusted closes and sends an exclusive period end", async () => {
    const chart = vi.fn().mockResolvedValue(yahooChartFixture())
    const provider = createYahooMarketHistoryProvider({ chart })

    const rows = await provider.marketHistory({
      symbol: " bali ",
      fromDate: "2026-08-01",
      throughDate: "2026-08-27",
      fetchedAt: "2026-08-27T07:00:00.000Z",
    })

    expect(chart).toHaveBeenCalledWith("BALI", {
      period1: "2026-08-01",
      period2: "2026-08-28",
      interval: "1d",
      return: "array",
    })
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      symbol: "BALI",
      marketDate: "2026-08-26",
      source: "yahoo-finance",
      freshness: "FRESH",
      fetchedAt: "2026-08-27T07:00:00.000Z",
    })
    expect(rows[0].closeUSD?.toString()).toBe("34.71")
    expect(rows[0].adjustedCloseUSD?.toString()).toBe("34.25")
  })

  it("does not publish partial rows with shared retrieval metadata", async () => {
    const provider = createYahooMarketHistoryProvider({
      chart: vi.fn().mockResolvedValue(yahooChartFixture({
        quotes: [{ ...yahooChartFixture().quotes[0], adjclose: null }],
      })),
    })

    const rows = await provider.marketHistory({
      symbol: "BALI",
      fromDate: "2026-08-01",
      throughDate: "2026-08-27",
      fetchedAt: "2026-08-27T07:00:00.000Z",
    })

    expect(rows).toEqual([])
  })

  it("maps TRY=X close to a dated USDTRY rate", async () => {
    const chart = vi.fn().mockResolvedValue(yahooChartFixture({
      symbol: "TRY=X",
      currency: "TRY",
      quotes: [{
        date: new Date("2026-08-27T06:01:01.000Z"),
        high: 48.14,
        low: 48.03,
        open: 48.09,
        close: 48.1301,
        adjclose: 48.1301,
        volume: 0,
      }],
    }))
    const provider = createYahooMarketHistoryProvider({ chart })

    const rows = await provider.fxHistory({
      pair: "USDTRY",
      fromDate: "2026-08-01",
      throughDate: "2026-08-27",
      fetchedAt: "2026-08-27T07:00:00.000Z",
    })

    expect(chart).toHaveBeenCalledWith("TRY=X", {
      period1: "2026-08-01",
      period2: "2026-08-28",
      interval: "1d",
      return: "array",
    })
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      pair: "USDTRY",
      marketDate: "2026-08-27",
      source: "yahoo-finance",
      freshness: "FRESH",
    })
    expect(rows[0].rate.toString()).toBe("48.1301")
  })

  it("maps FX daily bars in the exchange timezone instead of the UTC calendar day", async () => {
    const fixture = yahooChartFixture({
      symbol: "TRY=X",
      currency: "TRY",
      quotes: [{
        date: new Date("2025-08-25T23:00:00.000Z"),
        high: 41.2,
        low: 41,
        open: 41.1,
        close: 41.15,
        adjclose: 41.15,
        volume: 0,
      }],
    })
    fixture.meta.exchangeTimezoneName = "Europe/London"
    const provider = createYahooMarketHistoryProvider({
      chart: vi.fn().mockResolvedValue(fixture),
    })

    const rows = await provider.fxHistory({
      pair: "USDTRY",
      fromDate: "2025-08-26",
      throughDate: "2025-08-26",
      fetchedAt: "2026-08-27T12:00:00.000Z",
    })

    expect(rows).toHaveLength(1)
    expect(rows[0].marketDate).toBe("2025-08-26")
  })

  it("rejects unexpected currencies before observations can be persisted", async () => {
    const provider = createYahooMarketHistoryProvider({
      chart: vi.fn().mockResolvedValue(yahooChartFixture({ currency: "EUR" })),
    })

    await expect(provider.marketHistory({
      symbol: "BALI",
      fromDate: "2026-08-01",
      throughDate: "2026-08-27",
      fetchedAt: "2026-08-27T07:00:00.000Z",
    })).rejects.toThrow(/currency/i)
  })

  it("rejects duplicate market dates instead of choosing one silently", async () => {
    const quote = yahooChartFixture().quotes[0]
    const provider = createYahooMarketHistoryProvider({
      chart: vi.fn().mockResolvedValue(yahooChartFixture({ quotes: [quote, { ...quote }] })),
    })

    await expect(provider.marketHistory({
      symbol: "BALI",
      fromDate: "2026-08-01",
      throughDate: "2026-08-27",
      fetchedAt: "2026-08-27T07:00:00.000Z",
    })).rejects.toThrow(/duplicate/i)
  })

  it("rejects invalid bounds before calling the provider", async () => {
    const chart = vi.fn()
    const provider = createYahooMarketHistoryProvider({ chart })

    await expect(provider.marketHistory({
      symbol: "BALI",
      fromDate: "2026-08-28",
      throughDate: "2026-08-27",
      fetchedAt: "2026-08-27T07:00:00.000Z",
    })).rejects.toThrow(/range/i)
    expect(chart).not.toHaveBeenCalled()
  })
})
