import { describe, expect, it, vi } from "vitest"

import { fxRate, price } from "@/domain/portfolio/money"
import type { MarketHistoryProvider } from "@/lib/market-data/types"
import { ensureObservations } from "@/services/market-data/ensure-observations"
import { InMemoryObservationRefreshStore } from "../../../helpers/observation-refresh-store"

const NOW = new Date("2026-08-27T07:00:00.000Z")

function observation(symbol: string, fetchedAt = NOW.toISOString()) {
  return {
    symbol,
    marketDate: "2026-08-26",
    closeUSD: price("34.71"),
    adjustedCloseUSD: price("34.25"),
    source: "yahoo-finance",
    fetchedAt,
    freshness: "FRESH" as const,
  }
}

function usdTryObservation(fetchedAt = NOW.toISOString()) {
  return {
    pair: "USDTRY" as const,
    marketDate: "2026-08-27",
    rate: fxRate("48.1301"),
    source: "yahoo-finance",
    fetchedAt,
    freshness: "FRESH" as const,
  }
}

function provider(overrides: Partial<MarketHistoryProvider> = {}) {
  return {
    source: "yahoo-finance",
    marketHistory: vi.fn(async ({ symbol }) => [observation(symbol)]),
    fxHistory: vi.fn(async () => [usdTryObservation()]),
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
  it("hydrates empty coverage for normalized distinct symbols and USDTRY", async () => {
    const store = new InMemoryObservationRefreshStore()
    const source = provider()

    const result = await request({
      provider: source,
      store,
      symbols: [" bali ", "SPYI", "bali", "  "],
    })

    expect(source.marketHistory).toHaveBeenCalledTimes(2)
    expect(source.marketHistory).toHaveBeenNthCalledWith(1, {
      symbol: "BALI",
      fromDate: "2024-01-02",
      throughDate: "2026-08-27",
      fetchedAt: NOW.toISOString(),
    })
    expect(source.marketHistory).toHaveBeenNthCalledWith(2, {
      symbol: "SPYI",
      fromDate: "2024-01-02",
      throughDate: "2026-08-27",
      fetchedAt: NOW.toISOString(),
    })
    expect(source.fxHistory).toHaveBeenCalledWith({
      pair: "USDTRY",
      fromDate: "2024-01-02",
      throughDate: "2026-08-27",
      fetchedAt: NOW.toISOString(),
    })
    expect(store.marketWrites).toHaveLength(2)
    expect(store.fxWrites).toHaveLength(1)
    expect(result).toEqual({
      refreshedSymbols: ["BALI", "SPYI"],
      skippedSymbols: [],
      fxStatus: "refreshed",
      failures: [],
    })
  })

  it("refreshes the full range for a current valuation not fetched today", async () => {
    const store = new InMemoryObservationRefreshStore()
    store.marketStates.set("BALI|yahoo-finance", {
      rowCount: 620,
      firstMarketDate: "2024-01-02",
      lastMarketDate: "2026-08-26",
      lastFetchedAt: "2026-08-26T07:00:00.000Z",
    })
    store.fxStates.set("USDTRY|yahoo-finance", {
      rowCount: 670,
      firstMarketDate: "2024-01-02",
      lastMarketDate: "2026-08-27",
      lastFetchedAt: "2026-08-26T07:00:00.000Z",
    })
    const source = provider()

    await request({ provider: source, store })

    expect(source.marketHistory).toHaveBeenCalledWith(expect.objectContaining({
      fromDate: "2024-01-02",
      throughDate: "2026-08-27",
    }))
    expect(source.fxHistory).toHaveBeenCalledOnce()
  })

  it("reuses same-day current coverage and any retained historical coverage", async () => {
    const currentStore = new InMemoryObservationRefreshStore()
    currentStore.marketStates.set("BALI|yahoo-finance", {
      rowCount: 620,
      firstMarketDate: "2024-01-02",
      lastMarketDate: "2026-08-26",
      lastFetchedAt: "2026-08-27T00:01:00.000Z",
    })
    currentStore.fxStates.set("USDTRY|yahoo-finance", {
      rowCount: 670,
      firstMarketDate: "2024-01-02",
      lastMarketDate: "2026-08-27",
      lastFetchedAt: "2026-08-27T00:01:00.000Z",
    })
    const currentProvider = provider()

    const current = await request({ provider: currentProvider, store: currentStore })

    expect(currentProvider.marketHistory).not.toHaveBeenCalled()
    expect(currentProvider.fxHistory).not.toHaveBeenCalled()
    expect(current).toEqual({
      refreshedSymbols: [],
      skippedSymbols: ["BALI"],
      fxStatus: "skipped",
      failures: [],
    })

    const historicalStore = new InMemoryObservationRefreshStore()
    historicalStore.marketStates.set("BALI|yahoo-finance", {
      rowCount: 20,
      firstMarketDate: "2024-01-02",
      lastMarketDate: "2025-01-03",
      lastFetchedAt: "2025-01-03T00:01:00.000Z",
    })
    historicalStore.fxStates.set("USDTRY|yahoo-finance", {
      rowCount: 20,
      firstMarketDate: "2024-01-02",
      lastMarketDate: "2025-01-03",
      lastFetchedAt: "2025-01-03T00:01:00.000Z",
    })
    const historicalProvider = provider()

    await request({
      provider: historicalProvider,
      store: historicalStore,
      asOf: "2025-01-03",
    })

    expect(historicalProvider.marketHistory).not.toHaveBeenCalled()
    expect(historicalProvider.fxHistory).not.toHaveBeenCalled()
  })

  it("does not mistake a same-day short lookup for full portfolio coverage", async () => {
    const store = new InMemoryObservationRefreshStore()
    store.marketStates.set("BALI|yahoo-finance", {
      rowCount: 7,
      firstMarketDate: "2026-08-17",
      lastMarketDate: "2026-08-26",
      lastFetchedAt: "2026-08-27T00:01:00.000Z",
    })
    store.fxStates.set("USDTRY|yahoo-finance", {
      rowCount: 8,
      firstMarketDate: "2026-08-17",
      lastMarketDate: "2026-08-27",
      lastFetchedAt: "2026-08-27T00:01:00.000Z",
    })
    const source = provider()

    await request({ provider: source, store })

    expect(source.marketHistory).toHaveBeenCalledOnce()
    expect(source.fxHistory).toHaveBeenCalledOnce()
  })

  it("refreshes retained historical coverage when a range boundary exceeds the date rule", async () => {
    const store = new InMemoryObservationRefreshStore()
    store.marketStates.set("BALI|yahoo-finance", {
      rowCount: 20,
      firstMarketDate: "2024-02-01",
      lastMarketDate: "2025-01-03",
      lastFetchedAt: "2025-01-03T00:01:00.000Z",
    })
    store.fxStates.set("USDTRY|yahoo-finance", {
      rowCount: 20,
      firstMarketDate: "2024-01-02",
      lastMarketDate: "2024-12-01",
      lastFetchedAt: "2025-01-03T00:01:00.000Z",
    })
    const source = provider()

    await request({ provider: source, store, asOf: "2025-01-03" })

    expect(source.marketHistory).toHaveBeenCalledOnce()
    expect(source.fxHistory).toHaveBeenCalledOnce()
  })

  it("isolates provider failures and never attempts a destructive replacement", async () => {
    const store = new InMemoryObservationRefreshStore()
    const source = provider({
      marketHistory: vi.fn(async ({ symbol }) => {
        if (symbol === "BALI") throw new Error("secret provider response")
        return [observation(symbol)]
      }),
      fxHistory: vi.fn(async () => { throw new Error("upstream unavailable") }),
    })

    const result = await request({
      provider: source,
      store,
      symbols: ["BALI", "SPYI"],
    })

    expect(store.marketWrites).toEqual([[expect.objectContaining({ symbol: "SPYI" })]])
    expect(store.fxWrites).toEqual([])
    expect(result).toEqual({
      refreshedSymbols: ["SPYI"],
      skippedSymbols: [],
      fxStatus: "failed",
      failures: [
        { kind: "MARKET", subject: "BALI", category: "PROVIDER_ERROR" },
        { kind: "FX", subject: "USDTRY", category: "PROVIDER_ERROR" },
      ],
    })
    expect(JSON.stringify(result)).not.toContain("secret provider response")
  })

  it("coalesces identical in-flight refreshes for the same store", async () => {
    const store = new InMemoryObservationRefreshStore()
    let release: (() => void) | undefined
    const gate = new Promise<void>((resolve) => { release = resolve })
    const source = provider({
      marketHistory: vi.fn(async ({ symbol }) => {
        await gate
        return [observation(symbol)]
      }),
      fxHistory: vi.fn(async () => {
        await gate
        return [usdTryObservation()]
      }),
    })

    const first = request({ provider: source, store })
    const second = request({ provider: source, store })
    await vi.waitFor(() => {
      expect(source.marketHistory).toHaveBeenCalledOnce()
      expect(source.fxHistory).toHaveBeenCalledOnce()
    })
    release?.()

    const [firstResult, secondResult] = await Promise.all([first, second])
    expect(firstResult).toEqual(secondResult)
    expect(source.marketHistory).toHaveBeenCalledOnce()
    expect(source.fxHistory).toHaveBeenCalledOnce()
    expect(store.marketWrites).toHaveLength(1)
    expect(store.fxWrites).toHaveLength(1)
  })
})
