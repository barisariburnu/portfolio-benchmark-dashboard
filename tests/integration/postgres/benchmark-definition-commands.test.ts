import { PrismaPg } from "@prisma/adapter-pg"
import { PrismaClient } from "@prisma/client"
import { Pool } from "pg"
import { afterAll, beforeEach, describe, expect, it } from "vitest"

import {
  BenchmarkConflictError,
  BenchmarkNotFoundError,
  BenchmarkOrderConflictError,
  createBenchmarkDefinition,
  deleteBenchmarkDefinition,
  normalizeBenchmarkSymbol,
  reorderBenchmarkDefinitions,
} from "@/services/portfolio/benchmark-definition-commands"
import { createPrismaPortfolioRepositories } from "@/services/portfolio/prisma-repositories"

const pool = new Pool({
  connectionString: process.env.TEST_DATABASE_URL
    ?? "postgresql://portfolio_test_admin:portfolio_test_only@127.0.0.1:55438/portfolio_test",
  max: 4,
})
const client = new PrismaClient({ adapter: new PrismaPg(pool) })

function delay(milliseconds: number) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds))
}

async function installMutationDelay(operation: "INSERT" | "DELETE") {
  await client.$executeRawUnsafe(`
    create or replace function benchmark_mutation_delay() returns trigger
    language plpgsql as $$
    begin
      perform pg_sleep(0.25);
      if TG_OP = 'DELETE' then
        return OLD;
      end if;
      return NEW;
    end;
    $$;
    drop trigger if exists benchmark_mutation_delay_trigger on "BenchmarkDefinition";
    create trigger benchmark_mutation_delay_trigger
      before ${operation} on "BenchmarkDefinition"
      for each row execute function benchmark_mutation_delay();
  `)
}

async function removeMutationDelay() {
  await client.$executeRawUnsafe(`
    drop trigger if exists benchmark_mutation_delay_trigger on "BenchmarkDefinition";
    drop function if exists benchmark_mutation_delay();
  `)
}

describe.sequential("PostgreSQL owner-scoped benchmark commands", () => {
  beforeEach(async () => {
    await client.$executeRawUnsafe(`
      truncate table
        "AuthThrottle", "BenchmarkDefinition", "MarketObservation",
        "DividendEvent", "Trade", "CapitalFlow", "Setting", "User"
      restart identity cascade
    `)
    await client.user.createMany({ data: [
      { id: "user-1", username: "owner-1", passwordHash: "hash", passwordScheme: "ARGON2ID" },
      { id: "user-2", username: "owner-2", passwordHash: "hash", passwordScheme: "ARGON2ID" },
    ] })
  })

  afterAll(async () => {
    await client.$disconnect()
    await pool.end()
  })

  it("normalizes Yahoo Finance symbols", () => {
    expect(normalizeBenchmarkSymbol(" spy ")).toBe("SPY")
    expect(() => normalizeBenchmarkSymbol("bad symbol")).toThrow(RangeError)
  })

  it("validates before writing and appends within its owner", async () => {
    await client.benchmarkDefinition.create({ data: {
      userId: "user-2", symbol: "QQQ", displayName: "QQQ", sortOrder: 9,
      methodologyVersion: "pure-adjusted-close",
    } })
    const validated: string[] = []
    const created = await createBenchmarkDefinition({
      client, userId: "user-1", symbol: " spy ",
      validate: async (symbol) => { validated.push(symbol) },
    })
    expect(validated).toEqual(["SPY"])
    expect(created).toMatchObject({
      userId: "user-1", symbol: "SPY", displayName: "SPY", sortOrder: 0,
      methodologyVersion: "pure-adjusted-close",
    })
  })

  it("does not persist when validation fails", async () => {
    await expect(createBenchmarkDefinition({
      client, userId: "user-1", symbol: "VTI",
      validate: async () => { throw new Error("provider unavailable") },
    })).rejects.toThrow("provider unavailable")
    expect(await client.benchmarkDefinition.count()).toBe(0)
  })

  it("keeps a valid empty owner list without seeding defaults", async () => {
    await expect(createPrismaPortfolioRepositories(client).benchmarks.listForUser("user-1"))
      .resolves.toEqual([])
  })

  it("maps a concurrent uniqueness race to one conflict and one stored row", async () => {
    const outcomes = await Promise.allSettled([
      createBenchmarkDefinition({
        client, userId: "user-1", symbol: "QQQ", validate: async () => undefined,
      }),
      createBenchmarkDefinition({
        client, userId: "user-1", symbol: " qqq ", validate: async () => undefined,
      }),
    ])
    expect(outcomes.filter((outcome) => outcome.status === "fulfilled")).toHaveLength(1)
    expect(outcomes.find((outcome) => outcome.status === "rejected"))
      .toMatchObject({ reason: expect.any(BenchmarkConflictError) })
    expect(await client.benchmarkDefinition.count({
      where: { userId: "user-1", symbol: "QQQ" },
    })).toBe(1)
  })

  it("deletes only owned definitions and retains shared observations", async () => {
    const owned = await client.benchmarkDefinition.create({ data: {
      userId: "user-1", symbol: "VTI", displayName: "VTI", sortOrder: 0,
      methodologyVersion: "pure-adjusted-close",
    } })
    const foreign = await client.benchmarkDefinition.create({ data: {
      userId: "user-2", symbol: "SPY", displayName: "SPY", sortOrder: 0,
      methodologyVersion: "pure-adjusted-close",
    } })
    await client.marketObservation.create({ data: {
      symbol: "VTI", marketDate: new Date("2025-01-02T00:00:00.000Z"),
      source: "fixture", closeUSD: "100", adjustedCloseUSD: "99",
      freshness: "FRESH", fetchedAt: new Date("2025-01-03T00:00:00.000Z"),
    } })
    await expect(deleteBenchmarkDefinition({
      client, userId: "user-1", id: foreign.id,
    })).rejects.toBeInstanceOf(BenchmarkNotFoundError)
    await deleteBenchmarkDefinition({ client, userId: "user-1", id: owned.id })
    expect(await client.benchmarkDefinition.findUnique({ where: { id: foreign.id } })).not.toBeNull()
    expect(await client.marketObservation.count()).toBe(1)
  })

  it("compacts positions after deleting a middle definition", async () => {
    const rows = await Promise.all(["VTI", "SPY", "QQQ"].map((symbol, sortOrder) => (
      client.benchmarkDefinition.create({ data: {
        userId: "user-1", symbol, displayName: symbol, sortOrder,
        methodologyVersion: "pure-adjusted-close",
      } })
    )))

    await deleteBenchmarkDefinition({ client, userId: "user-1", id: rows[1].id })

    expect((await client.benchmarkDefinition.findMany({
      where: { userId: "user-1" },
      orderBy: { sortOrder: "asc" },
    })).map(({ symbol, sortOrder }) => ({ symbol, sortOrder }))).toEqual([
      { symbol: "VTI", sortOrder: 0 },
      { symbol: "QQQ", sortOrder: 1 },
    ])
  })

  it("serializes simultaneous different-symbol creates into unique dense positions", async () => {
    await installMutationDelay("INSERT")
    try {
      const outcomes = await Promise.allSettled([
        createBenchmarkDefinition({
          client, userId: "user-1", symbol: "SPY", validate: async () => undefined,
        }),
        createBenchmarkDefinition({
          client, userId: "user-1", symbol: "QQQ", validate: async () => undefined,
        }),
      ])

      expect(outcomes.every((outcome) => outcome.status === "fulfilled")).toBe(true)
      expect((await client.benchmarkDefinition.findMany({
        where: { userId: "user-1" },
        orderBy: { sortOrder: "asc" },
      })).map((row) => row.sortOrder)).toEqual([0, 1])
    } finally {
      await removeMutationDelay()
    }
  })

  it("returns a typed stale-order conflict when reorder races an add that linearizes first", async () => {
    const rows = await Promise.all(["VTI", "SPY"].map((symbol, sortOrder) => (
      client.benchmarkDefinition.create({ data: {
        userId: "user-1", symbol, displayName: symbol, sortOrder,
        methodologyVersion: "pure-adjusted-close",
      } })
    )))
    await installMutationDelay("INSERT")
    try {
      const addPromise = createBenchmarkDefinition({
        client, userId: "user-1", symbol: "QQQ", validate: async () => undefined,
      })
      await delay(50)
      const reorderPromise = reorderBenchmarkDefinitions({
        client,
        userId: "user-1",
        orderedIds: [rows[1].id, rows[0].id],
      })
      const [addOutcome, reorderOutcome] = await Promise.allSettled([
        addPromise,
        reorderPromise,
      ])

      expect(addOutcome.status).toBe("fulfilled")
      expect(reorderOutcome).toMatchObject({
        status: "rejected",
        reason: expect.any(BenchmarkOrderConflictError),
      })
      expect((await client.benchmarkDefinition.findMany({
        where: { userId: "user-1" },
        orderBy: { sortOrder: "asc" },
      })).map((row) => row.sortOrder)).toEqual([0, 1, 2])
    } finally {
      await removeMutationDelay()
    }
  })

  it("returns a typed stale-order conflict when reorder races a delete that linearizes first", async () => {
    const rows = await Promise.all(["VTI", "SPY", "QQQ"].map((symbol, sortOrder) => (
      client.benchmarkDefinition.create({ data: {
        userId: "user-1", symbol, displayName: symbol, sortOrder,
        methodologyVersion: "pure-adjusted-close",
      } })
    )))
    await installMutationDelay("DELETE")
    try {
      const deletePromise = deleteBenchmarkDefinition({
        client, userId: "user-1", id: rows[1].id,
      })
      await delay(50)
      const reorderPromise = reorderBenchmarkDefinitions({
        client,
        userId: "user-1",
        orderedIds: [rows[2].id, rows[1].id, rows[0].id],
      })
      const [deleteOutcome, reorderOutcome] = await Promise.allSettled([
        deletePromise,
        reorderPromise,
      ])

      expect(deleteOutcome.status).toBe("fulfilled")
      expect(reorderOutcome).toMatchObject({
        status: "rejected",
        reason: expect.any(BenchmarkOrderConflictError),
      })
      expect((await client.benchmarkDefinition.findMany({
        where: { userId: "user-1" },
        orderBy: { sortOrder: "asc" },
      })).map((row) => row.sortOrder)).toEqual([0, 1])
    } finally {
      await removeMutationDelay()
    }
  })

  it.each([
    { label: "duplicate", order: (ids: string[]) => [ids[0], ids[0], ids[2]] },
    { label: "missing", order: (ids: string[]) => ids.slice(0, 2) },
    { label: "extra or stale", order: (ids: string[]) => [...ids, "stale-id"] },
  ])("rejects a $label order without a partial write", async ({ order }) => {
    const rows = await Promise.all(["VTI", "SPY", "QQQ"].map((symbol, sortOrder) => (
      client.benchmarkDefinition.create({ data: {
        userId: "user-1", symbol, displayName: symbol, sortOrder,
        methodologyVersion: "pure-adjusted-close",
      } })
    )))
    await expect(reorderBenchmarkDefinitions({
      client, userId: "user-1", orderedIds: order(rows.map((row) => row.id)),
    })).rejects.toBeInstanceOf(BenchmarkOrderConflictError)
    expect((await client.benchmarkDefinition.findMany({
      where: { userId: "user-1" }, orderBy: { sortOrder: "asc" },
    })).map((row) => row.symbol)).toEqual(["VTI", "SPY", "QQQ"])
  })

  it("rejects foreign IDs without a partial write", async () => {
    const [first, second, foreign] = await Promise.all([
      client.benchmarkDefinition.create({ data: {
        userId: "user-1", symbol: "VTI", displayName: "VTI", sortOrder: 0,
        methodologyVersion: "pure-adjusted-close",
      } }),
      client.benchmarkDefinition.create({ data: {
        userId: "user-1", symbol: "SPY", displayName: "SPY", sortOrder: 1,
        methodologyVersion: "pure-adjusted-close",
      } }),
      client.benchmarkDefinition.create({ data: {
        userId: "user-2", symbol: "QQQ", displayName: "QQQ", sortOrder: 0,
        methodologyVersion: "pure-adjusted-close",
      } }),
    ])
    await expect(reorderBenchmarkDefinitions({
      client, userId: "user-1", orderedIds: [second.id, foreign.id],
    })).rejects.toBeInstanceOf(BenchmarkOrderConflictError)
    expect((await client.benchmarkDefinition.findMany({
      where: { userId: "user-1" }, orderBy: { sortOrder: "asc" },
    })).map((row) => row.id)).toEqual([first.id, second.id])
  })

  it("atomically writes and returns a dense owner-scoped order", async () => {
    const rows = await Promise.all(["VTI", "SPY", "QQQ"].map((symbol, sortOrder) => (
      client.benchmarkDefinition.create({ data: {
        userId: "user-1", symbol, displayName: symbol, sortOrder: sortOrder + 4,
        methodologyVersion: "pure-adjusted-close",
      } })
    )))
    const reordered = await reorderBenchmarkDefinitions({
      client, userId: "user-1", orderedIds: [rows[2].id, rows[0].id, rows[1].id],
    })
    expect(reordered.map(({ id, sortOrder }) => ({ id, sortOrder }))).toEqual([
      { id: rows[2].id, sortOrder: 0 },
      { id: rows[0].id, sortOrder: 1 },
      { id: rows[1].id, sortOrder: 2 },
    ])
  })
})
