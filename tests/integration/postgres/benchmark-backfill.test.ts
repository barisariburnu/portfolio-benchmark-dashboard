import { readFile } from "node:fs/promises"
import { resolve } from "node:path"
import { Pool } from "pg"
import { afterAll, beforeEach, describe, expect, it } from "vitest"

const databaseUrl = process.env.TEST_DATABASE_URL
  ?? "postgresql://portfolio_test_admin:portfolio_test_only@127.0.0.1:55438/portfolio_test"
const pool = new Pool({ connectionString: databaseUrl, max: 2 })
const migrationPath = resolve(
  "prisma/migrations/20260827090000_restore_legacy_benchmarks/migration.sql",
)

describe.sequential("legacy benchmark production backfill", () => {
  beforeEach(async () => {
    await pool.query(`
      truncate table
        "AuthThrottle", "BenchmarkDefinition", "FxObservation", "MarketObservation",
        "DividendEvent", "Trade", "CapitalFlow", "Setting", "User"
      restart identity cascade
    `)
    await pool.query(`
      insert into "User" (id, username, "passwordHash", "passwordScheme") values
        ('user-1', 'owner-1', 'hash', 'ARGON2ID'),
        ('user-2', 'owner-2', 'hash', 'ARGON2ID')
    `)
    await pool.query(`
      insert into "Setting" (id, "userId", key, value, "updatedAt") values
        ('s1', 'user-1', 'benchmark_symbols', ' vti,QQQ,vti,GC=F ', '2026-08-26T10:00:00Z'),
        ('s2', 'user-1', 'benchmark_name_VTI', 'Total US Market', '2026-08-26T10:00:00Z'),
        ('s3', 'user-1', 'benchmark_name_QQQ', 'Nasdaq 100', '2026-08-26T10:00:00Z'),
        ('s4', 'user-2', 'benchmark_symbol', 'SCHD', '2026-08-26T11:00:00Z'),
        ('s5', 'user-2', 'benchmark_name', 'US Dividend', '2026-08-26T11:00:00Z')
    `)
  })

  afterAll(async () => pool.end())

  it("backfills owner-scoped ordered definitions idempotently", async () => {
    const sql = await readFile(migrationPath, "utf8")
    await pool.query(sql)
    await pool.query(sql)

    const result = await pool.query(`
      select id, "userId", symbol, "displayName", "sortOrder", "methodologyVersion"
      from "BenchmarkDefinition" order by "userId", "sortOrder"
    `)
    expect(result.rows).toEqual([
      {
        id: "legacy-benchmark:user-1:VTI", userId: "user-1", symbol: "VTI",
        displayName: "Total US Market", sortOrder: 0, methodologyVersion: "pure-adjusted-close",
      },
      {
        id: "legacy-benchmark:user-1:QQQ", userId: "user-1", symbol: "QQQ",
        displayName: "Nasdaq 100", sortOrder: 1, methodologyVersion: "pure-adjusted-close",
      },
      {
        id: "legacy-benchmark:user-1:GC=F", userId: "user-1", symbol: "GC=F",
        displayName: "GC=F", sortOrder: 2, methodologyVersion: "pure-adjusted-close",
      },
      {
        id: "legacy-benchmark:user-2:SCHD", userId: "user-2", symbol: "SCHD",
        displayName: "US Dividend", sortOrder: 0, methodologyVersion: "pure-adjusted-close",
      },
    ])
  })
})
