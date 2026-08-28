import { execFileSync } from "node:child_process"
import {
  copyFileSync,
  cpSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { Pool } from "pg"
import { afterAll, describe, expect, it } from "vitest"

const databaseUrl = process.env.TEST_DATABASE_URL
  ?? "postgresql://portfolio_test_admin:portfolio_test_only@127.0.0.1:55438/portfolio_test"
const parsedDatabaseUrl = new URL(databaseUrl)
const adminUrl = new URL(databaseUrl)
adminUrl.pathname = "/postgres"
adminUrl.search = ""
const adminPool = new Pool({ connectionString: adminUrl.toString() })

function dockerUrl(database = parsedDatabaseUrl.pathname.slice(1)): string {
  const url = new URL(databaseUrl)
  url.hostname = "host.docker.internal"
  url.pathname = `/${database}`
  url.search = ""
  return url.toString()
}

function dockerPrismaUrl(database = parsedDatabaseUrl.pathname.slice(1)): string {
  const url = new URL(dockerUrl(database))
  url.searchParams.set("schema", "public")
  return url.toString()
}

function localPrismaUrl(database: string): string {
  const url = new URL(databaseUrl)
  url.pathname = `/${database}`
  url.searchParams.set("schema", "public")
  return url.toString()
}

function mount(path: string, target: string, readOnly = false): string {
  return `${resolve(path)}:${target}${readOnly ? ":ro" : ""}`
}

function runPostgresTool(args: string[], environment: Record<string, string>): string {
  const envArgs = Object.entries(environment).flatMap(([key, value]) => ["-e", `${key}=${value}`])
  const commandIndex = args.indexOf("sh")
  if (commandIndex < 0) throw new Error("postgres tool command must start with sh")
  return execFileSync("docker", [
    "run", "--rm",
    ...envArgs,
    ...args.slice(0, commandIndex),
    "postgres:17-alpine",
    ...args.slice(commandIndex),
  ], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] })
}

function createBackup(
  directory: string,
  timestamp = "20260826T120000Z",
  database = parsedDatabaseUrl.pathname.slice(1),
): string {
  runPostgresTool([
    "-v", mount("scripts", "/scripts", true),
    "-v", mount(directory, "/backups"),
    "sh", "/scripts/db-backup.sh",
  ], {
    DATABASE_URL: dockerUrl(database),
    BACKUP_DIR: "/backups",
    BACKUP_TIMESTAMP: timestamp,
    BACKUP_RETENTION_DAYS: "30",
  })
  return join(directory, `portfolio-${timestamp}.dump`)
}

function runPrismaDeploy(database: string, schemaPath: string): void {
  execFileSync(process.execPath, [
    resolve("node_modules/prisma/build/index.js"),
    "migrate",
    "deploy",
    `--config=${resolve("prisma.runtime.config.mjs")}`,
    `--schema=${resolve(schemaPath)}`,
  ], {
    encoding: "utf8",
    env: { ...process.env, DATABASE_URL: localPrismaUrl(database) },
    stdio: ["ignore", "pipe", "pipe"],
  })
}

function createPreDropMigrationTree(directory: string): string {
  const prismaDirectory = join(directory, "prisma")
  const migrationsDirectory = join(prismaDirectory, "migrations")
  mkdirSync(migrationsDirectory, { recursive: true })
  copyFileSync(resolve("prisma/schema.prisma"), join(prismaDirectory, "schema.prisma"))
  copyFileSync(
    resolve("prisma/migrations/migration_lock.toml"),
    join(migrationsDirectory, "migration_lock.toml"),
  )
  for (const entry of readdirSync(resolve("prisma/migrations"), { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name === "20260827190000_drop_fx_observation") continue
    cpSync(
      resolve("prisma/migrations", entry.name),
      join(migrationsDirectory, entry.name),
      { recursive: true },
    )
  }
  return join(prismaDirectory, "schema.prisma")
}

async function createDatabase(name: string): Promise<void> {
  if (!/^portfolio_restore_test_[a-z0-9_]+$/.test(name)) throw new Error("unsafe test database name")
  await adminPool.query(`create database "${name}"`)
}

async function dropDatabase(name: string): Promise<void> {
  if (!/^portfolio_restore_test_[a-z0-9_]+$/.test(name)) throw new Error("unsafe test database name")
  await adminPool.query(`select pg_terminate_backend(pid) from pg_stat_activity where datname = $1`, [name])
  await adminPool.query(`drop database if exists "${name}"`)
}

describe.sequential("PostgreSQL backup and restore operations", () => {
  afterAll(async () => adminPool.end())

  it("creates a dated custom dump and checksum, protects files, and expires old artifacts", () => {
    const directory = mkdtempSync(join(tmpdir(), "portfolio-backup-"))
    const oldDump = join(directory, "portfolio-20260701T000000Z.dump")
    const oldChecksum = `${oldDump}.sha256`
    writeFileSync(oldDump, "old")
    writeFileSync(oldChecksum, "old")
    const oldDate = new Date("2026-07-01T00:00:00.000Z")
    utimesSync(oldDump, oldDate, oldDate)
    utimesSync(oldChecksum, oldDate, oldDate)

    try {
      const dump = createBackup(directory)
      const checksum = `${dump}.sha256`
      expect(readdirSync(directory).sort()).toEqual([
        "portfolio-20260826T120000Z.dump",
        "portfolio-20260826T120000Z.dump.sha256",
      ])
      expect(statSync(dump).size).toBeGreaterThan(0)
      expect(readFileSync(checksum, "utf8")).toMatch(/^[a-f0-9]{64}\s+portfolio-20260826T120000Z\.dump\s*$/)

      runPostgresTool([
        "-v", mount(directory, "/backups", true),
        "sh", "-c", "cd /backups && sha256sum -c portfolio-20260826T120000Z.dump.sha256",
      ], {})

      const script = readFileSync(resolve("scripts/db-backup.sh"), "utf8")
      expect(script).toContain("umask 077")
      expect(script).toMatch(/chmod\s+600/)
    } finally {
      rmSync(directory, { recursive: true, force: true })
    }
  }, 60_000)

  it("leaves no final or temporary artifact when pg_dump fails", () => {
    const directory = mkdtempSync(join(tmpdir(), "portfolio-backup-failure-"))
    try {
      expect(() => runPostgresTool([
        "-v", mount("scripts", "/scripts", true),
        "-v", mount(directory, "/backups"),
        "sh", "/scripts/db-backup.sh",
      ], {
        DATABASE_URL: "postgresql://invalid:invalid@host.docker.internal:1/missing",
        BACKUP_DIR: "/backups",
        BACKUP_TIMESTAMP: "20260826T120100Z",
      })).toThrow()
      expect(readdirSync(directory)).toEqual([])
    } finally {
      rmSync(directory, { recursive: true, force: true })
    }
  })

  it("restores only into an empty target, deploys migrations, and reconciles source aggregates", async () => {
    const directory = mkdtempSync(join(tmpdir(), "portfolio-restore-"))
    const databaseName = `portfolio_restore_test_${process.pid}`
    const failureDatabaseName = `portfolio_restore_test_failure_${process.pid}`
    const source = new Pool({ connectionString: databaseUrl })
    await dropDatabase(databaseName)
    await dropDatabase(failureDatabaseName)
    await createDatabase(databaseName)
    await createDatabase(failureDatabaseName)

    try {
      await source.query(`delete from "User" where id = 'backup-fingerprint-user'`)
      await source.query(`
        insert into "User" (id, username, "passwordHash", "passwordScheme")
        values ('backup-fingerprint-user', 'backup_fingerprint_owner', 'hash', 'ARGON2ID');
        insert into "CapitalFlow" (
          id, "userId", kind, "marketDate", "amountUSD", sequence, "idempotencyKey", notes
        ) values (
          'backup-fingerprint-flow', 'backup-fingerprint-user', 'DEPOSIT', date '2026-08-26',
          101.00, 0, 'backup-fingerprint-flow-key', 'same-count corruption fixture'
        );
        insert into "Trade" (
          id, "userId", kind, symbol, "marketDate", "priceUSD", quantity,
          "commissionUSD", "capitalFlowId", sequence, "idempotencyKey", notes
        ) values (
          'backup-fingerprint-trade', 'backup-fingerprint-user', 'BUY', 'VTI', date '2026-08-26',
          100.00, 1.000000000000, 1.00, 'backup-fingerprint-flow', 1,
          'backup-fingerprint-trade-key', 'same-count corruption fixture'
        )
      `)
      const dump = createBackup(directory, "20260826T120200Z")
      const output = runPostgresTool([
        "-v", mount("scripts", "/scripts", true),
        "-v", mount("prisma", "/app/prisma", true),
        "-v", mount("tests/fixtures/validate-prisma-invocation.sh", "/fixtures/prisma-validator", true),
        "-v", mount(directory, "/backups", true),
        "-v", mount(directory, "/evidence"),
        "sh", "-c",
        "cp /fixtures/prisma-validator /tmp/prisma && chmod +x /tmp/prisma && PRISMA_BIN=/tmp/prisma sh /scripts/db-restore-smoke.sh /backups/portfolio-20260826T120200Z.dump",
      ], {
        RESTORE_DATABASE_URL: dockerPrismaUrl(databaseName),
        SOURCE_DATABASE_URL: dockerPrismaUrl(),
        FINGERPRINT_SQL_PATH: "/scripts/db-fingerprint.sql",
        EXPECTED_PRISMA_DATABASE_URL: dockerPrismaUrl(databaseName),
        PRISMA_INVOCATION_PATH: "/evidence/prisma-invocation.txt",
      })
      expect(output).toContain("RESTORE_STATUS=VERIFIED")
      expect(readFileSync(join(directory, "prisma-invocation.txt"), "utf8").trim()).toBe(
        "migrate deploy --config=/app/prisma.runtime.config.mjs --schema=/app/prisma/schema.prisma",
      )

      const fingerprintSql = readFileSync(resolve("scripts/db-fingerprint.sql"), "utf8")

      const restoreScript = readFileSync(resolve("scripts/db-restore-smoke.sh"), "utf8")
      expect(restoreScript).toContain("FINGERPRINT_SQL_PATH")

      const restoredUrl = new URL(databaseUrl)
      restoredUrl.pathname = `/${databaseName}`
      restoredUrl.search = ""
      const restored = new Pool({ connectionString: restoredUrl.toString() })
      try {
        await restored.query(`set datestyle to 'ISO, MDY'`)
        const isoDateStyle = await restored.query(fingerprintSql)
        await restored.query(`set datestyle to 'SQL, DMY'`)
        const sqlDateStyle = await restored.query(fingerprintSql)
        expect(sqlDateStyle.rows[0]).toEqual(isoDateStyle.rows[0])

        await restored.query(`set datestyle to 'ISO, MDY'`)
        const before = await restored.query(fingerprintSql)
        await restored.query(
          `update "Trade" set "commissionUSD" = "commissionUSD" + 0.01 where id = $1`,
          ["backup-fingerprint-trade"],
        )
        const after = await restored.query(fingerprintSql)
        expect(after.rows[0].trade_digest).not.toBe(before.rows[0].trade_digest)
        expect(after.rows[0].trades).toBe(before.rows[0].trades)

        const tables = await restored.query(`select count(*)::int as count from information_schema.tables where table_schema = 'public'`)
        expect(tables.rows[0].count).toBeGreaterThan(0)
        const restoredReferenceCounts = await restored.query(`
          select
            (select count(*)::int from "BenchmarkDefinition") as benchmarks,
            (select count(*)::int from "MarketObservation") as market_observations
        `)
        const sourceReferenceCounts = await source.query(`
          select
            (select count(*)::int from "BenchmarkDefinition") as benchmarks,
            (select count(*)::int from "MarketObservation") as market_observations
        `)
        expect(restoredReferenceCounts.rows[0]).toEqual(sourceReferenceCounts.rows[0])
      } finally {
        await restored.end()
      }

      expect(() => runPostgresTool([
        "-v", mount("scripts", "/scripts", true),
        "-v", mount("prisma", "/app/prisma", true),
        "-v", mount(directory, "/backups", true),
        "sh", "-c",
        "printf '#!/bin/sh\\nexit 0\\n' >/tmp/prisma && chmod +x /tmp/prisma && PRISMA_BIN=/tmp/prisma sh /scripts/db-restore-smoke.sh /backups/portfolio-20260826T120200Z.dump",
      ], {
        RESTORE_DATABASE_URL: dockerUrl(databaseName),
        SOURCE_DATABASE_URL: dockerUrl(),
      })).toThrow()

      expect(() => runPostgresTool([
        "-v", mount("scripts", "/scripts", true),
        "-v", mount("prisma", "/app/prisma", true),
        "-v", mount(directory, "/backups", true),
        "sh", "-c",
        "PRISMA_BIN=/bin/false sh /scripts/db-restore-smoke.sh /backups/portfolio-20260826T120200Z.dump",
      ], {
        RESTORE_DATABASE_URL: dockerPrismaUrl(failureDatabaseName),
        SOURCE_DATABASE_URL: dockerPrismaUrl(),
        FINGERPRINT_SQL_PATH: "/scripts/db-fingerprint.sql",
      })).toThrow()
      expect(statSync(dump).size).toBeGreaterThan(0)
    } finally {
      await dropDatabase(databaseName)
      await dropDatabase(failureDatabaseName)
      await source.query(`delete from "User" where id = 'backup-fingerprint-user'`)
      await source.end()
      rmSync(directory, { recursive: true, force: true })
    }
  }, 60_000)

  it("deploys the FX drop with real Prisma after restoring a pre-drop dump", async () => {
    const directory = mkdtempSync(join(tmpdir(), "portfolio-pre-fx-restore-"))
    const sourceDatabaseName = `portfolio_restore_test_pre_fx_${process.pid}`
    const targetDatabaseName = `portfolio_restore_test_post_fx_${process.pid}`
    await dropDatabase(sourceDatabaseName)
    await dropDatabase(targetDatabaseName)
    await createDatabase(sourceDatabaseName)
    await createDatabase(targetDatabaseName)

    try {
      const preDropSchema = createPreDropMigrationTree(directory)
      runPrismaDeploy(sourceDatabaseName, preDropSchema)
      const source = new Pool({ connectionString: localPrismaUrl(sourceDatabaseName) })
      try {
        await source.query(`
          insert into "FxObservation" (
            id, pair, "marketDate", source, rate, freshness, "fetchedAt"
          ) values (
            'pre-drop-fx', 'USDTRY', date '2026-08-26', 'fixture', 40, 'FRESH',
            timestamptz '2026-08-26T18:00:00Z'
          )
        `)
        const beforeDump = await source.query(`select count(*)::int as count from "FxObservation"`)
        expect(beforeDump.rows[0].count).toBe(1)
      } finally {
        await source.end()
      }

      const dump = createBackup(directory, "20260826T120300Z", sourceDatabaseName)
      runPostgresTool([
        "-v", mount(directory, "/backups", true),
        "sh", "-c",
        "pg_restore --exit-on-error --no-owner --no-privileges --dbname=\"$RESTORE_DATABASE_URL\" /backups/portfolio-20260826T120300Z.dump",
      ], { RESTORE_DATABASE_URL: dockerUrl(targetDatabaseName) })

      const target = new Pool({ connectionString: localPrismaUrl(targetDatabaseName) })
      try {
        const beforeDeploy = await target.query(`select count(*)::int as count from "FxObservation"`)
        expect(beforeDeploy.rows[0].count).toBe(1)

        runPrismaDeploy(targetDatabaseName, resolve("prisma/schema.prisma"))

        const migration = await target.query(`
          select count(*)::int as count
          from "_prisma_migrations"
          where migration_name = '20260827190000_drop_fx_observation'
            and finished_at is not null
            and rolled_back_at is null
        `)
        const table = await target.query(`
          select count(*)::int as count
          from information_schema.tables
          where table_schema = 'public' and table_name = 'FxObservation'
        `)
        expect(migration.rows[0].count).toBe(1)
        expect(table.rows[0].count).toBe(0)
        expect(statSync(dump).size).toBeGreaterThan(0)
      } finally {
        await target.end()
      }
    } finally {
      await dropDatabase(sourceDatabaseName)
      await dropDatabase(targetDatabaseName)
      rmSync(directory, { recursive: true, force: true })
    }
  }, 60_000)

  it("documents scheduling, verification, cutover approval, and a timed rollback", () => {
    const backupRunbook = readFileSync(resolve("docs/runbooks/database-backup-restore.md"), "utf8")
    const cutoverRunbook = readFileSync(resolve("docs/runbooks/production-cutover.md"), "utf8")

    expect(backupRunbook).toMatch(/daily|günlük/i)
    expect(backupRunbook).toContain("BACKUP_STATUS=SUCCESS")
    expect(backupRunbook).toContain("RESTORE_STATUS=VERIFIED")
    expect(backupRunbook).toMatch(/30.*day|30.*gün/i)
    expect(cutoverRunbook).toMatch(/owner approval|owner acceptance/i)
    expect(cutoverRunbook).toMatch(/freeze/i)
    expect(cutoverRunbook).toMatch(/secret rotation/i)
    expect(cutoverRunbook).toMatch(/rollback/i)
    expect(cutoverRunbook).toMatch(/15 minutes/i)
    expect(cutoverRunbook).not.toMatch(/password\s*[:=]\s*\S+/i)
  })
})
