import { describe, expect, it, vi } from "vitest"

import { price } from "@/domain/portfolio/money"
import type { MarketHistoryProvider } from "@/lib/market-data/types"
import { ensureObservations } from "@/services/market-data/ensure-observations"
import { InMemoryObservationRefreshStore } from "../../../helpers/observation-refresh-store"

const NOW = new Date("2026-08-27T07:00:00.000Z")

function observation(symbol: string) {
  return {
    symbol,
    marketDate: "2026-08-26",
    closeUSD: price("34.71"),
    adjustedCloseUSD: price("34.25"),
    source: "yahoo-finance",
    fetchedAt: NOW.toISOString(),
    freshness: "FRESH" as const,
  }
}

function provider(overrides: Partial<MarketHistoryProvider> = {}) {
  return {
    source: "yahoo-finance",
    marketHistory: vi.fn(async ({ symbol }) => [observation(symbol)]),
    ...overrides,
  } satisfies MarketHistoryProvider
}

function request(input: {
  provider: MarketHistoryProvider
  store: InMemoryObservationRefreshStore
  symbols?: readonly string[]
  asOf?: string
}) {
  return ensureObservations({
    provider: input.provider,
    store: input.store,
    symbols: input.symbols ?? ["BALI"],
    fromDate: "2024-01-02",
    asOf: input.asOf ?? "2026-08-27",
    now: () => NOW,
  })
}

describe("ensureObservations", () => {
  it("hydrates only normalized distinct market symbols", async () => {
    const store = new InMemoryObservationRefreshStore()
    const source = provider()

    const result = await request({ provider: source, store, symbols: [" bali ", "SPYI", "bali", "  "] })

    expect(source.marketHistory).toHaveBeenCalledTimes(2)
    expect(store.marketWrites).toHaveLength(2)
    expect("fxWrites" in store).toBe(false)
    expect(result).toEqual({
      refreshedSymbols: ["BALI", "SPYI"],
      skippedSymbols: [],
      failures: [],
    })
  })

  it("reuses complete same-day current coverage", async () => {
    const store = new InMemoryObservationRefreshStore()
    store.marketStates.set("BALI|yahoo-finance", {
      rowCount: 620,
      firstMarketDate: "2024-01-02",
      lastMarketDate: "2026-08-26",
      lastFetchedAt: "2026-08-27T00:01:00.000Z",
    })
    const source = provider()

    await expect(request({ provider: source, store })).resolves.toEqual({
      refreshedSymbols: [],
      skippedSymbols: ["BALI"],
      failures: [],
    })
    expect(source.marketHistory).not.toHaveBeenCalled()
  })

  it("refreshes when a retained range does not cover the requested boundary", async () => {
    const store = new InMemoryObservationRefreshStore()
    store.marketStates.set("BALI|yahoo-finance", {
      rowCount: 20,
      firstMarketDate: "2024-02-01",
      lastMarketDate: "2025-01-03",
      lastFetchedAt: "2025-01-03T00:01:00.000Z",
    })
    const source = provider()

    await request({ provider: source, store, asOf: "2025-01-03" })

    expect(source.marketHistory).toHaveBeenCalledOnce()
  })

  it("isolates market provider failures without leaking provider details", async () => {
    const store = new InMemoryObservationRefreshStore()
    const source = provider({
      marketHistory: vi.fn(async ({ symbol }) => {
        if (symbol === "BALI") throw new Error("secret provider response")
        return [observation(symbol)]
      }),
    })

    const result = await request({ provider: source, store, symbols: ["BALI", "SPYI"] })

    expect(store.marketWrites).toEqual([[expect.objectContaining({ symbol: "SPYI" })]])
    expect(result).toEqual({
      refreshedSymbols: ["SPYI"],
      skippedSymbols: [],
      failures: [{ kind: "MARKET", subject: "BALI", category: "PROVIDER_ERROR" }],
    })
    expect(JSON.stringify(result)).not.toContain("secret provider response")
  })
})
