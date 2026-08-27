import { randomUUID } from "node:crypto"

import { Prisma, type PrismaClient } from "@prisma/client"

import type {
  FxObservation,
  MarketDate,
  MarketObservation,
} from "../../domain/portfolio/types"
import type {
  ObservationRefreshState,
  ObservationRefreshStore,
} from "./observation-refresh-store"

interface PrismaObservationRefreshStoreOptions {
  batchSize?: number
}

function databaseDate(value: MarketDate): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new TypeError(`Invalid market date: ${value}`)
  }
  const date = new Date(`${value}T00:00:00.000Z`)
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new TypeError(`Invalid market date: ${value}`)
  }
  return date
}

function instant(value: string): Date {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) throw new TypeError("Invalid observation retrieval instant")
  return date
}

function normalizedSymbol(value: string): string {
  const symbol = value.trim().toUpperCase()
  if (!symbol) throw new TypeError("Observation symbol is required")
  return symbol
}

function requiredSource(value: string): string {
  const source = value.trim()
  if (!source) throw new TypeError("Observation source is required")
  return source
}

function chunks<T>(values: readonly T[], size: number): readonly T[][] {
  const result: T[][] = []
  for (let index = 0; index < values.length; index += size) {
    result.push(values.slice(index, index + size))
  }
  return result
}

function optionalDecimal(value: { toFixed(): string } | undefined): Prisma.Sql {
  return value === undefined ? Prisma.raw("NULL") : Prisma.sql`${value.toFixed()}::numeric`
}

function marketUpsert(rows: readonly MarketObservation[]): Prisma.Sql {
  for (const row of rows) {
    if (row.closeUSD === undefined || row.adjustedCloseUSD === undefined) {
      throw new TypeError("Refresh observations require raw and adjusted closes")
    }
  }
  const values = rows.map((row) => Prisma.sql`(
    ${randomUUID()},
    ${normalizedSymbol(row.symbol)},
    ${databaseDate(row.marketDate)}::date,
    ${requiredSource(row.source)},
    ${optionalDecimal(row.closeUSD)},
    ${optionalDecimal(row.adjustedCloseUSD)},
    ${row.freshness}::"ObservationFreshness",
    ${instant(row.fetchedAt)}::timestamptz
  )`)

  return Prisma.sql`
    insert into "MarketObservation" (
      id, symbol, "marketDate", source, "closeUSD", "adjustedCloseUSD", freshness, "fetchedAt"
    ) values ${Prisma.join(values)}
    on conflict (symbol, "marketDate", source) do update set
      "closeUSD" = coalesce(excluded."closeUSD", "MarketObservation"."closeUSD"),
      "adjustedCloseUSD" = coalesce(
        excluded."adjustedCloseUSD",
        "MarketObservation"."adjustedCloseUSD"
      ),
      freshness = excluded.freshness,
      "fetchedAt" = excluded."fetchedAt"
  `
}

function fxUpsert(rows: readonly FxObservation[]): Prisma.Sql {
  const values = rows.map((row) => Prisma.sql`(
    ${randomUUID()},
    ${row.pair},
    ${databaseDate(row.marketDate)}::date,
    ${requiredSource(row.source)},
    ${row.rate.toFixed()}::numeric,
    ${row.freshness}::"ObservationFreshness",
    ${instant(row.fetchedAt)}::timestamptz
  )`)

  return Prisma.sql`
    insert into "FxObservation" (
      id, pair, "marketDate", source, rate, freshness, "fetchedAt"
    ) values ${Prisma.join(values)}
    on conflict (pair, "marketDate", source) do update set
      rate = excluded.rate,
      freshness = excluded.freshness,
      "fetchedAt" = excluded."fetchedAt"
  `
}

function refreshState(input: {
  count: number
  firstMarketDate: Date | null
  lastMarketDate: Date | null
  lastFetchedAt: Date | null
}): ObservationRefreshState {
  return {
    rowCount: input.count,
    ...(input.firstMarketDate
      ? { firstMarketDate: input.firstMarketDate.toISOString().slice(0, 10) }
      : {}),
    ...(input.lastMarketDate
      ? { lastMarketDate: input.lastMarketDate.toISOString().slice(0, 10) }
      : {}),
    ...(input.lastFetchedAt ? { lastFetchedAt: input.lastFetchedAt.toISOString() } : {}),
  }
}

export function createPrismaObservationRefreshStore(
  client: PrismaClient,
  options: PrismaObservationRefreshStoreOptions = {},
): ObservationRefreshStore {
  const batchSize = options.batchSize ?? 500
  if (!Number.isSafeInteger(batchSize) || batchSize < 1) {
    throw new RangeError("Observation batch size must be a positive integer")
  }

  return {
    async marketState(input) {
      const aggregate = await client.marketObservation.aggregate({
        where: {
          symbol: normalizedSymbol(input.symbol),
          source: requiredSource(input.source),
          marketDate: {
            gte: databaseDate(input.fromDate),
            lte: databaseDate(input.throughDate),
          },
        },
        _count: { _all: true },
        _min: { marketDate: true },
        _max: { marketDate: true, fetchedAt: true },
      })
      return refreshState({
        count: aggregate._count._all,
        firstMarketDate: aggregate._min.marketDate,
        lastMarketDate: aggregate._max.marketDate,
        lastFetchedAt: aggregate._max.fetchedAt,
      })
    },

    async fxState(input) {
      const aggregate = await client.fxObservation.aggregate({
        where: {
          pair: input.pair,
          source: requiredSource(input.source),
          marketDate: {
            gte: databaseDate(input.fromDate),
            lte: databaseDate(input.throughDate),
          },
        },
        _count: { _all: true },
        _min: { marketDate: true },
        _max: { marketDate: true, fetchedAt: true },
      })
      return refreshState({
        count: aggregate._count._all,
        firstMarketDate: aggregate._min.marketDate,
        lastMarketDate: aggregate._max.marketDate,
        lastFetchedAt: aggregate._max.fetchedAt,
      })
    },

    async upsertMarketObservations(observations) {
      if (observations.length === 0) return
      await client.$transaction(
        chunks(observations, batchSize).map((batch) => client.$executeRaw(marketUpsert(batch))),
      )
    },

    async upsertFxObservations(observations) {
      if (observations.length === 0) return
      await client.$transaction(
        chunks(observations, batchSize).map((batch) => client.$executeRaw(fxUpsert(batch))),
      )
    },
  }
}
