import { describe, expect, it } from "vitest"

import { mapYahooHistoricalRows } from "@/lib/market-data/yahoo-provider"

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
