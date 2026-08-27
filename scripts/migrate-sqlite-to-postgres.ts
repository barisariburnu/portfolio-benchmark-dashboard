import Database from "better-sqlite3"
import Decimal from "decimal.js"
import { createHash } from "node:crypto"
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { Pool, type PoolClient } from "pg"

import { assertReconciliationReport } from "../src/services/migration/reconciliation-report"
import {
  projectLegacyBenchmarks,
  type ProjectedLegacyBenchmark,
} from "../src/services/migration/legacy-benchmarks"
import {
  type MigrationSnapshot,
  reconcileMigration,
} from "./reconcile-migration"

type MigrationMode = "dry-run" | "apply"
type MigrationDisposition = "DRY_RUN" | "IMPORTED" | "ALREADY_PRESENT"

interface LegacyUser {
  id: string
  username: string
  password: string
  displayName: string | null
  createdAt: string | number
  updatedAt: string | number
}

interface LegacySetting {
  id: string
  key: string
  value: string
  updatedAt: string | number
  userId: string | null
}

interface LegacyTransaction {
  id: string
  type: string
  symbol: string
  date: string | number
  price: number
  quantity: number
  commission: number
  notes: string | null
  exchangeRate: number
  totalUSD: number
  totalTRY: number
  createdAt: string | number
  updatedAt: string | number
  userId: string | null
}

interface NormalizedUser extends LegacyUser {
  username: string
  createdAtIso: string
  updatedAtIso: string
}

interface NormalizedSetting extends Omit<LegacySetting, "userId"> {
  userId: string
  updatedAtIso: string
}

interface NormalizedFlow {
  id: string
  userId: string
  marketDate: string
  amountUSD: string
  sequence: number
  idempotencyKey: string
  notes: string | null
  createdAtIso: string
  updatedAtIso: string
}

interface NormalizedTrade {
  id: string
  userId: string
  kind: "BUY" | "SELL"
  symbol: string
  marketDate: string
  priceUSD: string
  quantity: string
  commissionUSD: string
  capitalFlowId: string | null
  sequence: number
  notes: string | null
  createdAtIso: string
  updatedAtIso: string
}

interface NormalizedDividend {
  id: string
  userId: string
  kind: "DRIP" | "CASH"
  symbol: string
  marketDate: string
  netUSD: string
  reinvestmentPriceUSD: string | null
  reinvestedQuantity: string | null
  sequence: number
  idempotencyKey: string
  notes: string | null
  createdAtIso: string
  updatedAtIso: string
}

interface NormalizedFxObservation {
  id: string
  pair: "USDTRY"
  marketDate: string
  source: "legacy"
  rate: string
  fetchedAtIso: string
}

interface NormalizedLegacySource {
  users: NormalizedUser[]
  settings: NormalizedSetting[]
  capitalFlows: NormalizedFlow[]
  trades: NormalizedTrade[]
  dividends: NormalizedDividend[]
  fxObservations: NormalizedFxObservation[]
  benchmarkDefinitions: ProjectedLegacyBenchmark[]
  transactionCount: number
}

export interface MigrateLegacySqliteOptions {
  sourcePath: string
  databaseUrl: string
  mode: MigrationMode
  runId?: string
  clock?: () => Date
  beforeCommit?: () => void | Promise<void>
}

export interface MigrateLegacySqliteResult {
  disposition: MigrationDisposition
  report: ReturnType<typeof reconcileMigration>
}

function sha256File(path: string): string {
  return createHash("sha256").update(readFileSync(path)).digest("hex")
}

function instant(value: string | number, label: string): string {
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) throw new TypeError(`${label} is not a valid instant`)
  return date.toISOString()
}

function marketDate(value: string | number, label: string): string {
  return instant(value, label).slice(0, 10)
}

function positive(value: number, scale: number, label: string): string {
  const decimal = new Decimal(value)
  if (!decimal.isFinite() || !decimal.isPositive()) throw new RangeError(`${label} must be positive`)
  return decimal.toDecimalPlaces(scale, Decimal.ROUND_HALF_UP).toFixed(scale)
}

function nonnegative(value: number, scale: number, label: string): string {
  const decimal = new Decimal(value)
  if (!decimal.isFinite() || decimal.isNegative()) throw new RangeError(`${label} must be nonnegative`)
  return decimal.toDecimalPlaces(scale, Decimal.ROUND_HALF_UP).toFixed(scale)
}

function normalizedUsername(username: string): string {
  return username.normalize("NFKC").trim().toLocaleLowerCase("en-US")
}

function readAndNormalizeSource(sourcePath: string): NormalizedLegacySource {
  const sqlite = new Database(sourcePath, { readonly: true, fileMustExist: true })
  try {
    const users = sqlite.prepare(`select * from "User" order by id`).all() as LegacyUser[]
    const settings = sqlite.prepare(`select * from "Setting" order by id`).all() as LegacySetting[]
    const transactions = sqlite.prepare(`
      select * from "Transaction" order by date, "createdAt", id
    `).all() as LegacyTransaction[]
    const userIds = new Set(users.map((user) => user.id))

    if (users.length === 0) throw new TypeError("Legacy source has no users")
    if (users.some((user) => !normalizedUsername(user.username))) {
      throw new TypeError("Legacy username is empty after compatibility normalization")
    }
    if (new Set(users.map((user) => normalizedUsername(user.username))).size !== users.length) {
      throw new TypeError("Legacy usernames collide after compatibility normalization")
    }
    for (const setting of settings) {
      if (!setting.userId || !userIds.has(setting.userId)) throw new TypeError(`Orphan setting ownership: ${setting.id}`)
    }
    for (const transaction of transactions) {
      if (!transaction.userId || !userIds.has(transaction.userId)) throw new TypeError(`Orphan transaction ownership: ${transaction.id}`)
      if (!["BUY", "SELL", "DRIP", "DIVIDEND_CASH"].includes(transaction.type)) {
        throw new TypeError(`Unsupported legacy transaction type ${transaction.type}`)
      }
    }

    const normalizedUsers: NormalizedUser[] = users.map((user) => ({
      ...user,
      username: normalizedUsername(user.username),
      createdAtIso: instant(user.createdAt, `User ${user.id} createdAt`),
      updatedAtIso: instant(user.updatedAt, `User ${user.id} updatedAt`),
    }))
    const normalizedSettings: NormalizedSetting[] = settings.map((setting) => ({
      ...setting,
      userId: setting.userId!,
      updatedAtIso: instant(setting.updatedAt, `Setting ${setting.id} updatedAt`),
    }))

    const capitalFlows: NormalizedFlow[] = []
    const trades: NormalizedTrade[] = []
    const dividends: NormalizedDividend[] = []
    const fxByDate = new Map<string, NormalizedFxObservation>()

    transactions.forEach((transaction, index) => {
      const priceUSD = positive(transaction.price, 8, `Transaction ${transaction.id} price`)
      const quantity = positive(transaction.quantity, 12, `Transaction ${transaction.id} quantity`)
      const commissionUSD = nonnegative(transaction.commission, 6, `Transaction ${transaction.id} commission`)
      const date = marketDate(transaction.date, `Transaction ${transaction.id} date`)
      const createdAtIso = instant(transaction.createdAt, `Transaction ${transaction.id} createdAt`)
      const updatedAtIso = instant(transaction.updatedAt, `Transaction ${transaction.id} updatedAt`)
      const symbol = transaction.symbol.trim().toLocaleUpperCase("en-US")
      const sequence = index * 2

      if (!symbol) throw new TypeError(`Transaction ${transaction.id} symbol is required`)

      const notional = new Decimal(priceUSD).times(quantity)
      const expectedTotalUSD = transaction.type === "BUY"
        ? notional.plus(commissionUSD)
        : transaction.type === "SELL"
          ? notional.minus(commissionUSD)
          : notional
      const normalizedTotalUSD = new Decimal(transaction.totalUSD).toDecimalPlaces(6, Decimal.ROUND_HALF_UP).toFixed(6)
      const expectedTotalUSDFixed = expectedTotalUSD.toDecimalPlaces(6, Decimal.ROUND_HALF_UP).toFixed(6)
      if (normalizedTotalUSD !== expectedTotalUSDFixed) {
        throw new TypeError(`Transaction ${transaction.id} totalUSD does not reconcile to its source fields`)
      }
      if ((transaction.type === "DRIP" || transaction.type === "DIVIDEND_CASH") && commissionUSD !== "0.000000") {
        throw new TypeError(`Dividend ${transaction.id} cannot preserve a legacy commission`)
      }

      if (transaction.exchangeRate > 0) {
        const rate = positive(transaction.exchangeRate, 8, `Transaction ${transaction.id} exchange rate`)
        const existingFx = fxByDate.get(date)
        if (existingFx && new Decimal(existingFx.rate).minus(rate).abs().gt("0.00000100")) {
          throw new TypeError(`Conflicting legacy USDTRY rates on ${date}`)
        }
        if (!existingFx) {
          fxByDate.set(date, {
            id: `legacy-fx-USDTRY-${date}`,
            pair: "USDTRY",
            marketDate: date,
            source: "legacy",
            rate,
            fetchedAtIso: updatedAtIso,
          })
        }
      } else if (transaction.totalTRY !== 0) {
        throw new TypeError(`Transaction ${transaction.id} has TRY value without an exchange rate`)
      }

      if (transaction.exchangeRate > 0) {
        const expectedTRY = new Decimal(normalizedTotalUSD).times(transaction.exchangeRate)
          .toDecimalPlaces(6, Decimal.ROUND_HALF_UP)
        const normalizedTRY = new Decimal(transaction.totalTRY).toDecimalPlaces(6, Decimal.ROUND_HALF_UP)
        // The legacy application multiplied IEEE-754 values before its final rounding. Preserve
        // the exact USD amount and historical FX observation while allowing only that bounded
        // sub-cent TRY drift; materially different legacy totals still abort the import.
        if (expectedTRY.minus(normalizedTRY).abs().gt("0.000050")) {
          throw new TypeError(`Transaction ${transaction.id} totalTRY does not reconcile to its historical rate`)
        }
      }

      if (transaction.type === "BUY" || transaction.type === "SELL") {
        const capitalFlowId = transaction.type === "BUY" ? `${transaction.id}:deposit` : null
        trades.push({
          id: transaction.id,
          userId: transaction.userId!,
          kind: transaction.type,
          symbol,
          marketDate: date,
          priceUSD,
          quantity,
          commissionUSD,
          capitalFlowId,
          sequence: sequence + (transaction.type === "BUY" ? 1 : 0),
          notes: transaction.notes,
          createdAtIso,
          updatedAtIso,
        })
        if (transaction.type === "BUY") {
          const amountUSD = expectedTotalUSDFixed
          capitalFlows.push({
            id: capitalFlowId!,
            userId: transaction.userId!,
            marketDate: date,
            amountUSD,
            sequence,
            idempotencyKey: `legacy:${transaction.id}:deposit`,
            notes: transaction.notes,
            createdAtIso,
            updatedAtIso,
          })
        }
        return
      }

      const netUSD = expectedTotalUSDFixed
      dividends.push({
        id: transaction.id,
        userId: transaction.userId!,
        kind: transaction.type === "DRIP" ? "DRIP" : "CASH",
        symbol,
        marketDate: date,
        netUSD,
        reinvestmentPriceUSD: transaction.type === "DRIP" ? priceUSD : null,
        reinvestedQuantity: transaction.type === "DRIP" ? quantity : null,
        sequence,
        idempotencyKey: `legacy:${transaction.id}:dividend`,
        notes: transaction.notes,
        createdAtIso,
        updatedAtIso,
      })
    })

    return {
      users: normalizedUsers,
      settings: normalizedSettings,
      capitalFlows,
      trades,
      dividends,
      fxObservations: [...fxByDate.values()].sort((left, right) => left.marketDate.localeCompare(right.marketDate)),
      benchmarkDefinitions: projectLegacyBenchmarks(normalizedSettings),
      transactionCount: transactions.length,
    }
  } finally {
    sqlite.close()
  }
}

function sourceSnapshot(source: NormalizedLegacySource): MigrationSnapshot {
  return {
    users: source.users.map(({ id }) => ({ id })),
    settings: source.settings.map(({ id, userId }) => ({ id, userId })),
    capitalFlows: source.capitalFlows.map(({ id, userId, amountUSD }) => ({ id, userId, amountUSD })),
    trades: source.trades.map(({ id, userId, kind, symbol, quantity, commissionUSD, capitalFlowId }) => ({
      id, userId, kind, symbol, quantity, commissionUSD, capitalFlowId,
    })),
    dividends: source.dividends.map(({ id, userId, kind, symbol, netUSD, reinvestedQuantity }) => ({
      id, userId, kind, symbol, netUSD, reinvestedQuantity,
    })),
    fxObservations: source.fxObservations.map(({ id, pair, marketDate, source: observationSource, rate }) => ({
      id, pair, marketDate, source: observationSource, rate,
    })),
    benchmarkDefinitions: source.benchmarkDefinitions.map(({
      id, userId, symbol, displayName, sortOrder, methodologyVersion,
    }) => ({ id, userId, symbol, displayName, sortOrder, methodologyVersion })),
    ownershipValid: true,
  }
}

async function targetSnapshot(client: PoolClient): Promise<MigrationSnapshot> {
  const users = await client.query(`select id from "User" order by id`)
  const settings = await client.query(`select id, "userId" from "Setting" order by id`)
  const flows = await client.query(`select id, "userId", "amountUSD"::text as "amountUSD" from "CapitalFlow" order by id`)
  const trades = await client.query(`select id, "userId", kind::text, symbol, quantity::text, "commissionUSD"::text as "commissionUSD", "capitalFlowId" from "Trade" order by id`)
  const dividends = await client.query(`select id, "userId", kind::text, symbol, "netUSD"::text as "netUSD", "reinvestedQuantity"::text as "reinvestedQuantity" from "DividendEvent" order by id`)
  const fxObservations = await client.query(`select id, pair, "marketDate"::text as "marketDate", source, rate::text from "FxObservation" order by id`)
  const benchmarkDefinitions = await client.query(`
    select id, "userId", symbol, "displayName", "sortOrder", "methodologyVersion"
    from "BenchmarkDefinition" order by "userId", "sortOrder", symbol
  `)
  const ownership = await client.query(`
      select not exists (
        select 1 from "Setting" s left join "User" u on u.id = s."userId" where u.id is null
        union all
        select 1 from "CapitalFlow" f left join "User" u on u.id = f."userId" where u.id is null
        union all
        select 1 from "Trade" t left join "User" u on u.id = t."userId" where u.id is null
        union all
        select 1 from "DividendEvent" d left join "User" u on u.id = d."userId" where u.id is null
        union all
        select 1 from "BenchmarkDefinition" b left join "User" u on u.id = b."userId" where u.id is null
      ) as valid
    `)
  return {
    users: users.rows,
    settings: settings.rows,
    capitalFlows: flows.rows,
    trades: trades.rows,
    dividends: dividends.rows,
    fxObservations: fxObservations.rows,
    benchmarkDefinitions: benchmarkDefinitions.rows,
    ownershipValid: ownership.rows[0].valid,
  }
}

function targetIsEmpty(snapshot: MigrationSnapshot): boolean {
  return snapshot.users.length + snapshot.settings.length + snapshot.capitalFlows.length
    + snapshot.trades.length + snapshot.dividends.length + snapshot.fxObservations.length
    + snapshot.benchmarkDefinitions.length === 0
}

function hasSameImportedIdentities(source: MigrationSnapshot, target: MigrationSnapshot): boolean {
  const ids = (rows: Array<{ id: string }>) => rows.map((row) => row.id).sort()
  return JSON.stringify({
    users: ids(source.users),
    settings: ids(source.settings),
    capitalFlows: ids(source.capitalFlows),
    trades: ids(source.trades),
    dividends: ids(source.dividends),
    fxObservations: ids(source.fxObservations),
    benchmarkDefinitions: ids(source.benchmarkDefinitions),
  }) === JSON.stringify({
    users: ids(target.users),
    settings: ids(target.settings),
    capitalFlows: ids(target.capitalFlows),
    trades: ids(target.trades),
    dividends: ids(target.dividends),
    fxObservations: ids(target.fxObservations),
    benchmarkDefinitions: ids(target.benchmarkDefinitions),
  })
}

function reportFor(
  source: NormalizedLegacySource,
  target: MigrationSnapshot,
  runId: string,
  sourceSha256: string,
  startedAt: string,
  finishedAt: string,
) {
  return reconcileMigration({
    runId,
    sourceSha256,
    startedAt,
    finishedAt,
    sourceTransactionCount: source.transactionCount,
    source: sourceSnapshot(source),
    target,
  })
}

async function insertSource(client: PoolClient, source: NormalizedLegacySource): Promise<void> {
  for (const user of source.users) {
    await client.query(`
      insert into "User" (id, username, "passwordHash", "passwordScheme", "displayName", "createdAt", "updatedAt")
      values ($1, $2, $3, 'LEGACY_SHA256', $4, $5, $6)
    `, [user.id, user.username, user.password, user.displayName, user.createdAtIso, user.updatedAtIso])
  }
  for (const setting of source.settings) {
    await client.query(`
      insert into "Setting" (id, "userId", key, value, "updatedAt") values ($1, $2, $3, $4, $5)
    `, [setting.id, setting.userId, setting.key, setting.value, setting.updatedAtIso])
  }
  for (const definition of source.benchmarkDefinitions) {
    await client.query(`
      insert into "BenchmarkDefinition" (
        id, "userId", symbol, "displayName", "sortOrder", "methodologyVersion", "createdAt", "updatedAt"
      ) values ($1, $2, $3, $4, $5, $6, $7, $8)
    `, [
      definition.id, definition.userId, definition.symbol, definition.displayName,
      definition.sortOrder, definition.methodologyVersion,
      definition.createdAtIso, definition.updatedAtIso,
    ])
  }
  for (const flow of source.capitalFlows) {
    await client.query(`
      insert into "CapitalFlow" (
        id, "userId", kind, "marketDate", "amountUSD", sequence, "idempotencyKey", notes, "createdAt", "updatedAt"
      ) values ($1, $2, 'DEPOSIT', $3, $4, $5, $6, $7, $8, $9)
    `, [flow.id, flow.userId, flow.marketDate, flow.amountUSD, flow.sequence, flow.idempotencyKey, flow.notes, flow.createdAtIso, flow.updatedAtIso])
  }
  for (const trade of source.trades) {
    await client.query(`
      insert into "Trade" (
        id, "userId", kind, symbol, "marketDate", "priceUSD", quantity, "commissionUSD",
        "capitalFlowId", sequence, notes, "createdAt", "updatedAt"
      ) values ($1, $2, $3::"TradeKind", $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
    `, [trade.id, trade.userId, trade.kind, trade.symbol, trade.marketDate, trade.priceUSD, trade.quantity,
      trade.commissionUSD, trade.capitalFlowId, trade.sequence, trade.notes, trade.createdAtIso, trade.updatedAtIso])
  }
  for (const dividend of source.dividends) {
    await client.query(`
      insert into "DividendEvent" (
        id, "userId", kind, symbol, "marketDate", "netUSD", "reinvestmentPriceUSD",
        "reinvestedQuantity", sequence, "idempotencyKey", notes, "createdAt", "updatedAt"
      ) values ($1, $2, $3::"DividendKind", $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
    `, [dividend.id, dividend.userId, dividend.kind, dividend.symbol, dividend.marketDate, dividend.netUSD,
      dividend.reinvestmentPriceUSD, dividend.reinvestedQuantity, dividend.sequence,
      dividend.idempotencyKey, dividend.notes, dividend.createdAtIso, dividend.updatedAtIso])
  }
  for (const observation of source.fxObservations) {
    await client.query(`
      insert into "FxObservation" (id, pair, "marketDate", source, rate, freshness, "fetchedAt")
      values ($1, $2, $3, $4, $5, 'FRESH', $6)
    `, [observation.id, observation.pair, observation.marketDate, observation.source, observation.rate, observation.fetchedAtIso])
  }
}

export async function migrateLegacySqlite(options: MigrateLegacySqliteOptions): Promise<MigrateLegacySqliteResult> {
  const sourcePath = resolve(options.sourcePath)
  const sourceSha256 = sha256File(sourcePath)
  const source = readAndNormalizeSource(sourcePath)
  if (sha256File(sourcePath) !== sourceSha256) throw new Error("Legacy source changed while it was being read")

  const clock = options.clock ?? (() => new Date())
  const startedAt = clock().toISOString()
  const runId = options.runId ?? `sqlite-${startedAt.replace(/[^0-9]/g, "")}`
  const pool = new Pool({ connectionString: options.databaseUrl, max: 1 })
  const client = await pool.connect()

  try {
    const existing = await targetSnapshot(client)
    if (options.mode === "dry-run") {
      if (!targetIsEmpty(existing)) throw new Error("PostgreSQL target must be empty for dry-run projection")
      const report = reportFor(source, sourceSnapshot(source), runId, sourceSha256, startedAt, clock().toISOString())
      assertReconciliationReport(report)
      return { disposition: "DRY_RUN", report }
    }

    if (!targetIsEmpty(existing)) {
      const report = reportFor(source, existing, runId, sourceSha256, startedAt, clock().toISOString())
      if (report.status === "VERIFIED" && hasSameImportedIdentities(sourceSnapshot(source), existing)) {
        return { disposition: "ALREADY_PRESENT", report }
      }
      throw new Error("PostgreSQL target is not empty and does not match this completed import")
    }

    await client.query("begin")
    try {
      await insertSource(client, source)
      if (sha256File(sourcePath) !== sourceSha256) throw new Error("Legacy source changed before commit")
      const imported = await targetSnapshot(client)
      const report = reportFor(source, imported, runId, sourceSha256, startedAt, clock().toISOString())
      assertReconciliationReport(report)
      await options.beforeCommit?.()
      await client.query("commit")
      return { disposition: "IMPORTED", report }
    } catch (error) {
      await client.query("rollback")
      throw error
    }
  } finally {
    client.release()
    await pool.end()
  }
}

interface CliOptions {
  sourcePath: string
  databaseUrl: string
  mode: MigrationMode
  reportPath?: string
}

function parseCli(argv: string[]): CliOptions {
  const valueAfter = (flag: string) => {
    const index = argv.indexOf(flag)
    return index >= 0 ? argv[index + 1] : undefined
  }
  const sourcePath = valueAfter("--source")
  const databaseUrl = valueAfter("--database-url") ?? process.env.DATABASE_URL
  const mode = argv.includes("--apply") ? "apply" : "dry-run"
  if (!sourcePath || !databaseUrl) {
    throw new Error("Usage: migrate:sqlite -- --source <copy.db> --database-url <postgres-url> [--dry-run|--apply] [--report <path>]")
  }
  return { sourcePath, databaseUrl, mode, reportPath: valueAfter("--report") }
}

async function main(): Promise<void> {
  const options = parseCli(process.argv.slice(2))
  const result = await migrateLegacySqlite(options)
  const serialized = `${JSON.stringify(result.report, null, 2)}\n`
  if (options.reportPath) {
    mkdirSync(dirname(resolve(options.reportPath)), { recursive: true })
    writeFileSync(resolve(options.reportPath), serialized, { encoding: "utf8", mode: 0o600 })
  }
  process.stdout.write(serialized)
}

const invokedPath = process.argv[1] ? resolve(process.argv[1]) : ""
if (invokedPath && fileURLToPath(import.meta.url) === invokedPath) {
  main().catch((error) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
    process.exitCode = 1
  })
}
