import { describe, expect, it, vi } from "vitest"

import { createYahooClient } from "@/lib/market-data/yahoo-client"

describe("Yahoo client construction", () => {
  it("limits provider concurrency at the integration boundary", () => {
    const chart = vi.fn()
    const construct = vi.fn(() => ({ chart }))

    const client = createYahooClient(construct)

    expect(client.chart).toBe(chart)
    expect(construct).toHaveBeenCalledWith({
      suppressNotices: ["yahooSurvey", "ripHistorical"],
      queue: { concurrency: 2, interval: 250 },
    })
  })
})
