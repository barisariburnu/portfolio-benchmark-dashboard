import { describe, expect, it, vi } from "vitest"

import { money, price } from "@/domain/portfolio/money"
import type { MarketObservation } from "@/domain/portfolio/types"
import {
  BenchmarkProviderError,
  BenchmarkUnavailableError,
  validateBenchmarkMarketData,
} from "@/services/portfolio/benchmark-market-validation"
import { goldenPortfolio } from "../../fixtures/golden-portfolio"
import { createGoldenRepositories } from "../../helpers/golden-repositories"

const validInput = {
  userId: goldenPortfolio.userId,
  symbol: "VTI",
  asOf: goldenPortfolio.asOf,
  repositories: createGoldenRepositories(),
  refresh: async () => ({
    refreshedSymbols: [] as string[],
    skippedSymbols: ["VTI"],
    failures: [],
  }),
}

describe("benchmark market validation", () => {
  it("hydrates from the first source event and validates adjusted-close observations", async () => {
    const refresh = vi.fn(validInput.refresh)
    await expect(validateBenchmarkMarketData({ ...validInput, refresh })).resolves.toBeUndefined()
    expect(refresh).toHaveBeenCalledWith({
      symbols: ["VTI"], fromDate: "2024-01-02", asOf: "2025-12-31",
    })
  })

  it("uses ten calendar days before asOf when the owner has no source events", async () => {
    const observation: MarketObservation = {
      symbol: "VTI", marketDate: "2025-12-31", closeUSD: price("100"),
      adjustedCloseUSD: price("99"), source: "fixture", freshness: "FRESH",
      fetchedAt: "2026-01-01T00:00:00.000Z",
    }
    const refresh = vi.fn(validInput.refresh)
    await validateBenchmarkMarketData({
      ...validInput,
      refresh,
      repositories: {
        ...validInput.repositories,
        sourceEvents: {
          listForUser: async () => ({ capitalFlows: [], trades: [], dividends: [] }),
        },
        marketData: { listMarketObservations: async () => [observation] },
      },
    })
    expect(refresh).toHaveBeenCalledWith({
      symbols: ["VTI"], fromDate: "2025-12-21", asOf: "2025-12-31",
    })
  })

  it("classifies provider failures when no retained adjusted-close data is usable", async () => {
    await expect(validateBenchmarkMarketData({
      ...validInput,
      refresh: async () => ({
        refreshedSymbols: [], skippedSymbols: [],
        failures: [{ kind: "MARKET", subject: "VTI", category: "PROVIDER_ERROR" }],
      }),
      repositories: {
        ...validInput.repositories,
        marketData: { listMarketObservations: async () => [] },
      },
    })).rejects.toBeInstanceOf(BenchmarkProviderError)
  })

  it("classifies an empty provider response as unavailable", async () => {
    await expect(validateBenchmarkMarketData({
      ...validInput,
      refresh: async () => ({
        refreshedSymbols: [], skippedSymbols: [],
        failures: [{ kind: "MARKET", subject: "VTI", category: "EMPTY_RESPONSE" }],
      }),
      repositories: {
        ...validInput.repositories,
        marketData: { listMarketObservations: async () => [] },
      },
    })).rejects.toBeInstanceOf(BenchmarkUnavailableError)
  })

  it("prefers retained valid observations over a transient provider failure", async () => {
    await expect(validateBenchmarkMarketData({
      ...validInput,
      refresh: async () => ({
        refreshedSymbols: [], skippedSymbols: [],
        failures: [{ kind: "MARKET", subject: "VTI", category: "PROVIDER_ERROR" }],
      }),
    })).resolves.toBeUndefined()
  })

  it("requires adjusted close rather than accepting close-only rows", async () => {
    const closeOnly = goldenPortfolio.marketObservations.map((observation) => ({
      symbol: observation.symbol,
      marketDate: observation.marketDate,
      closeUSD: price(observation.closeUSD),
      source: observation.source,
      fetchedAt: observation.fetchedAt,
      freshness: observation.freshness,
    }))
    await expect(validateBenchmarkMarketData({
      ...validInput,
      repositories: {
        ...validInput.repositories,
        marketData: {
          listMarketObservations: async () => closeOnly.filter((row) => row.symbol === "VTI"),
        },
      },
    })).rejects.toBeInstanceOf(BenchmarkUnavailableError)
  })

  it("does not treat real dividend events as benchmark state transitions", async () => {
    const observation: MarketObservation = {
      symbol: "VTI", marketDate: "2025-12-31", closeUSD: price("100"),
      adjustedCloseUSD: price("95"), source: "fixture", freshness: "FRESH",
      fetchedAt: "2026-01-01T00:00:00.000Z",
    }
    await expect(validateBenchmarkMarketData({
      ...validInput,
      repositories: {
        ...validInput.repositories,
        sourceEvents: {
          listForUser: async () => ({
            capitalFlows: [],
            trades: [],
            dividends: [{
              eventType: "DIVIDEND", id: "dividend-only", userId: validInput.userId,
              kind: "CASH", symbol: "AAPL", marketDate: "2025-12-25",
              netUSD: money("1000"), sequence: 1,
            }],
          }),
        },
        marketData: { listMarketObservations: async () => [observation] },
      },
    })).resolves.toBeUndefined()
  })
})
