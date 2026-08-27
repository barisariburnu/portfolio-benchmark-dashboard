import Decimal from "decimal.js"
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { fileURLToPath } from "node:url"

import {
  assertReconciliationReport,
  buildReconciliationReport,
  type ReconciliationCheck,
  type ReconciliationReport,
} from "../src/services/migration/reconciliation-report"

export interface MigrationUserRow {
  id: string
}

export interface MigrationSettingRow {
  id: string
  userId: string
}

export interface MigrationCapitalFlowRow {
  id: string
  userId: string
  amountUSD: string
}

export interface MigrationTradeRow {
  id: string
  userId: string
  kind: "BUY" | "SELL"
  symbol: string
  quantity: string
  commissionUSD: string
  capitalFlowId: string | null
}

export interface MigrationDividendRow {
  id: string
  userId: string
  kind: "DRIP" | "CASH"
  symbol: string
  netUSD: string
  reinvestedQuantity: string | null
}

export interface MigrationFxRow {
  id: string
  pair: string
  marketDate: string
  source: string
  rate: string
}

export interface MigrationBenchmarkRow {
  id: string
  userId: string
  symbol: string
  displayName: string
  sortOrder: number
  methodologyVersion: string
}

export interface MigrationSnapshot {
  users: MigrationUserRow[]
  settings: MigrationSettingRow[]
  capitalFlows: MigrationCapitalFlowRow[]
  trades: MigrationTradeRow[]
  dividends: MigrationDividendRow[]
  fxObservations: MigrationFxRow[]
  benchmarkDefinitions: MigrationBenchmarkRow[]
  ownershipValid: boolean
}

export interface ReconcileMigrationInput {
  runId: string
  sourceSha256: string
  startedAt: string
  finishedAt: string
  sourceTransactionCount: number
  source: MigrationSnapshot
  target: MigrationSnapshot
}

function sum(values: string[]): string {
  return values.reduce((total, value) => total.plus(value), new Decimal(0)).toFixed(6)
}

function positionQuantities(snapshot: MigrationSnapshot): Record<string, string> {
  const positions = new Map<string, Decimal>()
  const change = (symbol: string, quantity: string, sign: 1 | -1) => {
    positions.set(symbol, (positions.get(symbol) ?? new Decimal(0)).plus(new Decimal(quantity).times(sign)))
  }

  for (const trade of snapshot.trades) {
    change(trade.symbol, trade.quantity, trade.kind === "BUY" ? 1 : -1)
  }
  for (const dividend of snapshot.dividends) {
    if (dividend.kind === "DRIP" && dividend.reinvestedQuantity) {
      change(dividend.symbol, dividend.reinvestedQuantity, 1)
    }
  }

  return Object.fromEntries([...positions.entries()]
    .filter(([, quantity]) => !quantity.isZero())
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([symbol, quantity]) => [symbol, quantity.toFixed(12)]))
}

function sampleValues(snapshot: MigrationSnapshot) {
  return {
    contributedUSD: sum(snapshot.capitalFlows.map((flow) => flow.amountUSD)),
    commissionsUSD: sum(snapshot.trades.map((trade) => trade.commissionUSD)),
    dividendNetUSD: sum(snapshot.dividends.map((dividend) => dividend.netUSD)),
    positions: positionQuantities(snapshot),
    fxRates: Object.fromEntries(snapshot.fxObservations
      .map((observation) => [`${observation.pair}:${observation.marketDate}:${observation.source}`, observation.rate])
      .sort(([left], [right]) => left.localeCompare(right))),
    benchmarks: snapshot.benchmarkDefinitions
      .slice()
      .sort((left, right) => left.userId.localeCompare(right.userId)
        || left.sortOrder - right.sortOrder || left.symbol.localeCompare(right.symbol))
      .map(({ id, userId, symbol, displayName, sortOrder, methodologyVersion }) => ({
        id, userId, symbol, displayName, sortOrder, methodologyVersion,
      })),
  }
}

function equal(left: unknown, right: unknown): boolean {
  return JSON.stringify(left) === JSON.stringify(right)
}

function check(name: ReconciliationCheck["name"], source: unknown, target: unknown): ReconciliationCheck {
  return { name, source, target, tolerance: "0", passed: equal(source, target) }
}

export function reconcileMigration(input: ReconcileMigrationInput): ReconciliationReport {
  const sourcePositions = positionQuantities(input.source)
  const targetPositions = positionQuantities(input.target)
  const sourceSamples = sampleValues(input.source)
  const targetSamples = sampleValues(input.target)

  return buildReconciliationReport({
    runId: input.runId,
    sourceSha256: input.sourceSha256,
    startedAt: input.startedAt,
    finishedAt: input.finishedAt,
    checks: [
      check("users.count", input.source.users.length, input.target.users.length),
      check("settings.count", input.source.settings.length, input.target.settings.length),
      check("transactions.count", input.sourceTransactionCount, input.target.trades.length + input.target.dividends.length),
      check("transactions.ownership", input.source.ownershipValid, input.target.ownershipValid),
      check("buy.contributedUSD", sourceSamples.contributedUSD, targetSamples.contributedUSD),
      check("commissions.totalUSD", sourceSamples.commissionsUSD, targetSamples.commissionsUSD),
      check("dividends.count", input.source.dividends.length, input.target.dividends.length),
      check("dividends.netUSD", sourceSamples.dividendNetUSD, targetSamples.dividendNetUSD),
      check("benchmarks.count", input.source.benchmarkDefinitions.length, input.target.benchmarkDefinitions.length),
      check("benchmarks.definitions", sourceSamples.benchmarks, targetSamples.benchmarks),
      check("positions.openQuantity", sourcePositions, targetPositions),
      check("dashboard.sampleValues", sourceSamples, targetSamples),
    ],
  })
}

function validateSavedReport(path: string): ReconciliationReport {
  const parsed = JSON.parse(readFileSync(resolve(path), "utf8")) as ReconciliationReport
  const rebuilt = buildReconciliationReport({
    runId: parsed.runId,
    sourceSha256: parsed.sourceSha256,
    startedAt: parsed.startedAt,
    finishedAt: parsed.finishedAt,
    checks: parsed.checks,
  })
  if (rebuilt.status !== parsed.status || parsed.migrationVersion !== "sqlite-to-postgres-v1") {
    throw new Error("Saved reconciliation report metadata is inconsistent")
  }
  assertReconciliationReport(rebuilt)
  return rebuilt
}

const invokedPath = process.argv[1] ? resolve(process.argv[1]) : ""
if (invokedPath && fileURLToPath(import.meta.url) === invokedPath) {
  const reportIndex = process.argv.indexOf("--report")
  const reportPath = reportIndex >= 0 ? process.argv[reportIndex + 1] : undefined
  try {
    if (!reportPath) throw new Error("Usage: reconcile:migration -- --report <reconciliation-report.json>")
    const report = validateSavedReport(reportPath)
    process.stdout.write(`${JSON.stringify({ status: report.status, checks: report.checks.length })}\n`)
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
    process.exitCode = 1
  }
}
