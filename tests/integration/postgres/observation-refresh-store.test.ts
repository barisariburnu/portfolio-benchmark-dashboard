import { PrismaPg } from "@prisma/adapter-pg"
import { PrismaClient } from "@prisma/client"
import { Pool } from "pg"
import { afterAll, beforeEach, describe, expect, it } from "vitest"

import { fxRate, price } from "@/domain/portfolio/money"
import type { FxObservation, MarketObservation } from "@/domain/portfolio/types"
import { createPrismaObservationRefreshStore } from "@/services/market-data/prisma-observation-refresh-store"

const pool = new Pool({
  connectionString: process.env.TEST_DATABASE_URL
    ?? "postgresql://portfolio_test_admin:portfolio_test_only@127.0.0.1:55438/portfolio_test",
  max: 5,
})
const client = new PrismaClient({ adapter: new PrismaPg(pool) })
const store = createPrismaObservationRefreshStore(client, { batchSize: 2 })

function market(input: {
  symbol?: string
  marketDate: string
  close?: string
  adjusted?: string
  fetchedAt?: string
}): MarketObservation {
  return {
    symbol: input.symbol ?? "BALI",
    marketDate: input.marketDate,
    ...(input.close ? { closeUSD: price(input.close) } : {}),
    ...(input.adjusted ? { adjustedCloseUSD: price(input.adjusted) } : {}),
    source: "yahoo-finance",
    fetchedAt: input.fetchedAt ?? "2026-08-27T07:00:00.000Z",
    freshness: "FRESH",
  }
}

function fx(marketDate: string, rate: string): FxObservation {
  return {
    pair: "USDTRY",
    marketDate,
    rate: fxRate(rate),
    source: "yahoo-finance",
    fetchedAt: "2026-08-27T07:00:00.000Z",
    freshness: "FRESH",
  }
}

describe.sequential("Prisma observation refresh store", () => {
  beforeEach(async () => {
    await client.$executeRawUnsafe(`truncate table "FxObservation", "MarketObservation"`)
  })

  afterAll(async () => {
    await client.$disconnect()
    await pool.end()
  })

  it("writes bounded market and FX batches and derives inclusive refresh state", async () => {
    await store.upsertMarketObservations([
      market({ marketDate: "2026-08-24", close: "31", adjusted: "30.5" }),
      market({ marketDate: "2026-08-25", close: "32", adjusted: "31.5" }),
      market({ marketDate: "2026-08-26", close: "33", adjusted: "32.5" }),
    ])
    await store.upsertFxObservations([
      fx("2026-08-25", "48.01"),
      fx("2026-08-26", "48.11"),
      fx("2026-08-27", "48.13"),
    ])

    expect(await client.marketObservation.count()).toBe(3)
    expect(await client.fxObservation.count()).toBe(3)
    await expect(store.marketState({
      symbol: "BALI",
      source: "yahoo-finance",
      fromDate: "2026-08-25",
      throughDate: "2026-08-26",
    })).resolves.toEqual({
      rowCount: 2,
      firstMarketDate: "2026-08-25",
      lastMarketDate: "2026-08-26",
      lastFetchedAt: "2026-08-27T07:00:00.000Z",
    })
    await expect(store.fxState({
      pair: "USDTRY",
      source: "yahoo-finance",
      fromDate: "2026-08-26",
      throughDate: "2026-08-27",
    })).resolves.toEqual({
      rowCount: 2,
      firstMarketDate: "2026-08-26",
      lastMarketDate: "2026-08-27",
      lastFetchedAt: "2026-08-27T07:00:00.000Z",
    })
  })

  it("updates prices and retrieval metadata on a unique-key conflict without changing identity", async () => {
    await store.upsertMarketObservations([
      market({ marketDate: "2026-08-26", close: "33", adjusted: "32.5" }),
    ])
    const original = await client.marketObservation.findFirstOrThrow()

    await store.upsertMarketObservations([{
      ...market({
        marketDate: "2026-08-26",
        close: "34.71",
        adjusted: "34.25",
        fetchedAt: "2026-08-28T07:00:00.000Z",
      }),
      freshness: "STALE",
    }])

    const updated = await client.marketObservation.findFirstOrThrow()
    expect(updated.id).toBe(original.id)
    expect(updated.closeUSD?.toFixed(8)).toBe("34.71000000")
    expect(updated.adjustedCloseUSD?.toFixed(8)).toBe("34.25000000")
    expect(updated.freshness).toBe("STALE")
    expect(updated.fetchedAt.toISOString()).toBe("2026-08-28T07:00:00.000Z")
  })

  it("replaces revised adjusted history while preserving raw close and row count", async () => {
    await store.upsertMarketObservations([
      market({ marketDate: "2026-08-25", close: "33", adjusted: "32" }),
      market({ marketDate: "2026-08-26", close: "34", adjusted: "33" }),
    ])

    await store.upsertMarketObservations([
      market({ marketDate: "2026-08-25", close: "33", adjusted: "31.5" }),
      market({ marketDate: "2026-08-26", close: "34", adjusted: "32.5" }),
    ])

    const rows = await client.marketObservation.findMany({ orderBy: { marketDate: "asc" } })
    expect(rows).toHaveLength(2)
    expect(rows.map((row) => row.closeUSD?.toFixed(8))).toEqual(["33.00000000", "34.00000000"])
    expect(rows.map((row) => row.adjustedCloseUSD?.toFixed(8)))
      .toEqual(["31.50000000", "32.50000000"])
  })

  it("rejects a partial refresh without relabeling retained values or metadata", async () => {
    await store.upsertMarketObservations([
      market({ marketDate: "2026-08-26", close: "34", adjusted: "33" }),
    ])

    await expect(store.upsertMarketObservations([
      market({ marketDate: "2026-08-26", close: "34.5", fetchedAt: "2026-08-28T07:00:00.000Z" }),
    ])).rejects.toThrow(/raw and adjusted/i)

    const retained = await client.marketObservation.findFirstOrThrow()
    expect(retained.closeUSD?.toFixed(8)).toBe("34.00000000")
    expect(retained.adjustedCloseUSD?.toFixed(8)).toBe("33.00000000")
    expect(retained.fetchedAt.toISOString()).toBe("2026-08-27T07:00:00.000Z")
  })

  it("keeps one row under concurrent conflicting market and FX upserts", async () => {
    await Promise.all([
      store.upsertMarketObservations([market({ marketDate: "2026-08-26", close: "34", adjusted: "33" })]),
      store.upsertMarketObservations([market({ marketDate: "2026-08-26", close: "35", adjusted: "34" })]),
      store.upsertFxObservations([fx("2026-08-26", "48.1")]),
      store.upsertFxObservations([fx("2026-08-26", "48.2")]),
    ])

    expect(await client.marketObservation.count()).toBe(1)
    expect(await client.fxObservation.count()).toBe(1)
    expect(["34.00000000", "35.00000000"]).toContain(
      (await client.marketObservation.findFirstOrThrow()).closeUSD?.toFixed(8),
    )
    expect(["48.10000000", "48.20000000"]).toContain(
      (await client.fxObservation.findFirstOrThrow()).rate.toFixed(8),
    )
  })
})
