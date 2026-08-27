import Database from "better-sqlite3"
import { copyFileSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { Pool } from "pg"
import { afterAll, beforeEach, describe, expect, it } from "vitest"

import { migrateLegacySqlite } from "../../../scripts/migrate-sqlite-to-postgres"

const databaseUrl = process.env.TEST_DATABASE_URL
const fixturePath = resolve("tests/fixtures/legacy-portfolio.db")
const pool = databaseUrl ? new Pool({ connectionString: databaseUrl }) : undefined

async function resetTarget(): Promise<void> {
  await pool!.query(`
    truncate table
      "AuthThrottle", "BenchmarkDefinition", "FxObservation", "MarketObservation",
      "DividendEvent", "Trade", "CapitalFlow", "Setting", "User"
    restart identity cascade
  `)
}

async function targetCounts(): Promise<Record<string, number>> {
  const result = await pool!.query(`
    select
      (select count(*)::int from "User") as users,
      (select count(*)::int from "Setting") as settings,
      (select count(*)::int from "CapitalFlow") as flows,
      (select count(*)::int from "Trade") as trades,
      (select count(*)::int from "DividendEvent") as dividends,
      (select count(*)::int from "FxObservation") as fx,
      (select count(*)::int from "BenchmarkDefinition") as benchmarks
  `)
  return result.rows[0]
}

describe.skipIf(!databaseUrl).sequential("transactional SQLite importer", () => {
  beforeEach(resetTarget)
  afterAll(async () => pool?.end())

  it("performs a verified dry-run without writing to PostgreSQL", async () => {
    const result = await migrateLegacySqlite({
      sourcePath: fixturePath,
      databaseUrl: databaseUrl!,
      mode: "dry-run",
      runId: "fixture-dry-run",
      clock: () => new Date("2026-08-26T10:00:00.000Z"),
    })

    expect(result.disposition).toBe("DRY_RUN")
    expect(result.report.status).toBe("VERIFIED")
    expect(result.report.sourceSha256).toMatch(/^[a-f0-9]{64}$/)
    expect(await targetCounts()).toEqual({ users: 0, settings: 0, flows: 0, trades: 0, dividends: 0, fx: 0, benchmarks: 0 })
  })

  it("imports the fixture exactly and treats the same source as idempotent", async () => {
    const first = await migrateLegacySqlite({
      sourcePath: fixturePath,
      databaseUrl: databaseUrl!,
      mode: "apply",
      runId: "fixture-apply",
    })
    const second = await migrateLegacySqlite({
      sourcePath: fixturePath,
      databaseUrl: databaseUrl!,
      mode: "apply",
      runId: "fixture-apply-again",
    })

    expect(first.disposition).toBe("IMPORTED")
    expect(first.report.status).toBe("VERIFIED")
    expect(second.disposition).toBe("ALREADY_PRESENT")
    expect(second.report.status).toBe("VERIFIED")
    expect(await targetCounts()).toEqual({
      users: 1, settings: 7, flows: 2, trades: 3, dividends: 2, fx: 5, benchmarks: 3,
    })
    const definitions = await pool!.query(`
      select id, "userId", symbol, "displayName", "sortOrder", "methodologyVersion"
      from "BenchmarkDefinition" order by "userId", "sortOrder"
    `)
    expect(definitions.rows).toEqual([
      {
        id: "legacy-benchmark:legacy-user-1:VTI", userId: "legacy-user-1", symbol: "VTI",
        displayName: "Total US Market", sortOrder: 0, methodologyVersion: "pure-adjusted-close",
      },
      {
        id: "legacy-benchmark:legacy-user-1:QQQ", userId: "legacy-user-1", symbol: "QQQ",
        displayName: "Nasdaq 100", sortOrder: 1, methodologyVersion: "pure-adjusted-close",
      },
      {
        id: "legacy-benchmark:legacy-user-1:GC=F", userId: "legacy-user-1", symbol: "GC=F",
        displayName: "Gold Futures", sortOrder: 2, methodologyVersion: "pure-adjusted-close",
      },
    ])
  })

  it("rejects orphaned legacy ownership and leaves the target empty", async () => {
    const directory = mkdtempSync(join(tmpdir(), "portfolio-orphan-"))
    const sourcePath = join(directory, "legacy-orphan.db")
    copyFileSync(fixturePath, sourcePath)
    const sqlite = new Database(sourcePath)
    sqlite.prepare(`update "Transaction" set "userId" = null where "id" = ?`).run("legacy-buy-1")
    sqlite.close()

    try {
      await expect(migrateLegacySqlite({
        sourcePath,
        databaseUrl: databaseUrl!,
        mode: "apply",
        runId: "fixture-orphan",
      })).rejects.toThrow(/orphan|ownership/i)
      expect(await targetCounts()).toEqual({ users: 0, settings: 0, flows: 0, trades: 0, dividends: 0, fx: 0, benchmarks: 0 })
    } finally {
      rmSync(directory, { recursive: true, force: true })
    }
  })

  it("rounds legacy floats once at the declared PostgreSQL scales", async () => {
    await migrateLegacySqlite({
      sourcePath: fixturePath,
      databaseUrl: databaseUrl!,
      mode: "apply",
      runId: "fixture-precision",
    })

    const result = await pool!.query(`
      select "priceUSD"::text as price, quantity::text as quantity,
             "commissionUSD"::text as commission
      from "Trade" where id = 'legacy-buy-2'
    `)
    expect(result.rows[0]).toEqual({
      price: "401.23456789",
      quantity: "0.333333333333",
      commission: "0.750000",
    })
  })

  it("normalizes compatibility-equivalent legacy usernames to the login lookup form", async () => {
    const directory = mkdtempSync(join(tmpdir(), "portfolio-username-"))
    const sourcePath = join(directory, "legacy-username.db")
    copyFileSync(fixturePath, sourcePath)
    const sqlite = new Database(sourcePath)
    sqlite.prepare(`update "User" set username = ?`).run(" ＦＯＯ ")
    sqlite.close()

    try {
      await migrateLegacySqlite({
        sourcePath,
        databaseUrl: databaseUrl!,
        mode: "apply",
        runId: "fixture-username-normalization",
      })
      const result = await pool!.query(`select username from "User"`)
      expect(result.rows).toEqual([{ username: "foo" }])
    } finally {
      rmSync(directory, { recursive: true, force: true })
    }
  })

  it("fails cutover explicitly when a legacy username normalizes to empty", async () => {
    const directory = mkdtempSync(join(tmpdir(), "portfolio-empty-username-"))
    const sourcePath = join(directory, "legacy-empty-username.db")
    copyFileSync(fixturePath, sourcePath)
    const sqlite = new Database(sourcePath)
    sqlite.prepare(`update "User" set username = ?`).run("   ")
    sqlite.close()

    try {
      await expect(migrateLegacySqlite({
        sourcePath,
        databaseUrl: databaseUrl!,
        mode: "apply",
        runId: "fixture-empty-username",
      })).rejects.toThrow(/username.*empty|normalization/i)
      expect(await targetCounts()).toEqual({ users: 0, settings: 0, flows: 0, trades: 0, dividends: 0, fx: 0, benchmarks: 0 })
    } finally {
      rmSync(directory, { recursive: true, force: true })
    }
  })

  it("rolls every inserted row back when the transaction fails before commit", async () => {
    await expect(migrateLegacySqlite({
      sourcePath: fixturePath,
      databaseUrl: databaseUrl!,
      mode: "apply",
      runId: "fixture-rollback",
      beforeCommit: () => {
        throw new Error("injected pre-commit failure")
      },
    })).rejects.toThrow(/injected pre-commit failure/i)

    expect(await targetCounts()).toEqual({ users: 0, settings: 0, flows: 0, trades: 0, dividends: 0, fx: 0, benchmarks: 0 })
  })

  it("rejects legacy dashboard totals that do not reconcile to source fields", async () => {
    const directory = mkdtempSync(join(tmpdir(), "portfolio-totals-"))
    const sourcePath = join(directory, "legacy-totals.db")
    copyFileSync(fixturePath, sourcePath)
    const sqlite = new Database(sourcePath)
    sqlite.prepare(`update "Transaction" set "totalUSD" = "totalUSD" + 1 where "id" = ?`).run("legacy-buy-1")
    sqlite.close()

    try {
      await expect(migrateLegacySqlite({
        sourcePath,
        databaseUrl: databaseUrl!,
        mode: "apply",
        runId: "fixture-bad-totals",
      })).rejects.toThrow(/totalUSD|dashboard total/i)
      expect(await targetCounts()).toEqual({ users: 0, settings: 0, flows: 0, trades: 0, dividends: 0, fx: 0, benchmarks: 0 })
    } finally {
      rmSync(directory, { recursive: true, force: true })
    }
  })

  it("refuses a non-empty target that is not the same completed import", async () => {
    await pool!.query(`
      insert into "User" (id, username, "passwordHash", "passwordScheme")
      values ('unrelated', 'unrelated', 'not-a-real-hash', 'LEGACY_SHA256')
    `)

    await expect(migrateLegacySqlite({
      sourcePath: fixturePath,
      databaseUrl: databaseUrl!,
      mode: "apply",
      runId: "fixture-nonempty",
    })).rejects.toThrow(/target.*empty|unrelated/i)
  })

  it("does not accept aggregate-equivalent rows as the same idempotent import", async () => {
    await migrateLegacySqlite({
      sourcePath: fixturePath,
      databaseUrl: databaseUrl!,
      mode: "apply",
      runId: "fixture-identity-first",
    })
    await pool!.query(`update "Trade" set id = 'aggregate-impostor' where id = 'legacy-sell-1'`)

    await expect(migrateLegacySqlite({
      sourcePath: fixturePath,
      databaseUrl: databaseUrl!,
      mode: "apply",
      runId: "fixture-identity-second",
    })).rejects.toThrow(/target.*empty|same completed import/i)
  })

  it("keeps projected benchmark ownership isolated for multiple legacy users", async () => {
    const directory = mkdtempSync(join(tmpdir(), "portfolio-benchmark-owners-"))
    const sourcePath = join(directory, "legacy-benchmark-owners.db")
    copyFileSync(fixturePath, sourcePath)
    const sqlite = new Database(sourcePath)
    sqlite.prepare(`
      insert into "User" (id, username, password, "displayName", "createdAt", "updatedAt")
      select 'legacy-user-2', 'second-owner', password, 'Second Owner', "createdAt", "updatedAt"
      from "User" where id = 'legacy-user-1'
    `).run()
    sqlite.prepare(`
      insert into "Setting" (id, key, value, "updatedAt", "userId")
      select 'legacy-user-2-benchmark', 'benchmark_symbol', 'SCHD', "updatedAt", 'legacy-user-2'
      from "User" where id = 'legacy-user-1'
    `).run()
    sqlite.close()

    try {
      await migrateLegacySqlite({
        sourcePath,
        databaseUrl: databaseUrl!,
        mode: "apply",
        runId: "fixture-benchmark-owners",
      })
      const result = await pool!.query(`
        select "userId", symbol from "BenchmarkDefinition" order by "userId", "sortOrder"
      `)
      expect(result.rows).toEqual([
        { userId: "legacy-user-1", symbol: "VTI" },
        { userId: "legacy-user-1", symbol: "QQQ" },
        { userId: "legacy-user-1", symbol: "GC=F" },
        { userId: "legacy-user-2", symbol: "SCHD" },
      ])
    } finally {
      rmSync(directory, { recursive: true, force: true })
    }
  })
})
