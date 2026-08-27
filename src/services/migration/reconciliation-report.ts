export const REQUIRED_RECONCILIATION_CHECKS = [
  "users.count",
  "settings.count",
  "transactions.count",
  "transactions.ownership",
  "buy.contributedUSD",
  "commissions.totalUSD",
  "dividends.count",
  "dividends.netUSD",
  "benchmarks.count",
  "benchmarks.definitions",
  "positions.openQuantity",
  "dashboard.sampleValues",
] as const

export type ReconciliationCheckName = typeof REQUIRED_RECONCILIATION_CHECKS[number]

export interface ReconciliationCheck {
  name: ReconciliationCheckName
  source: unknown
  target: unknown
  tolerance: string
  passed: boolean
  details?: string
}

export interface ReconciliationReport {
  runId: string
  migrationVersion: "sqlite-to-postgres-v1"
  sourceSha256: string
  startedAt: string
  finishedAt: string
  status: "VERIFIED" | "FAILED"
  checks: ReconciliationCheck[]
}

export type ReconciliationReportInput = Omit<
  ReconciliationReport,
  "migrationVersion" | "status"
>

export function buildReconciliationReport(
  input: ReconciliationReportInput,
): ReconciliationReport {
  const names = input.checks.map((check) => check.name)
  const uniqueNames = new Set(names)

  if (uniqueNames.size !== names.length) {
    throw new TypeError("Reconciliation report contains a duplicate check")
  }

  for (const requiredName of REQUIRED_RECONCILIATION_CHECKS) {
    if (!uniqueNames.has(requiredName)) {
      throw new TypeError(`Reconciliation report is missing required check ${requiredName}`)
    }
  }

  if (!/^[a-f0-9]{64}$/.test(input.sourceSha256)) {
    throw new TypeError("Source SHA-256 must contain 64 lowercase hexadecimal characters")
  }

  if (!input.runId || !Number.isFinite(Date.parse(input.startedAt)) || !Number.isFinite(Date.parse(input.finishedAt))) {
    throw new TypeError("Reconciliation report identity and timestamps are required")
  }

  return {
    ...input,
    migrationVersion: "sqlite-to-postgres-v1",
    status: input.checks.every((check) => check.passed) ? "VERIFIED" : "FAILED",
  }
}

export function assertReconciliationReport(
  report: ReconciliationReport,
): asserts report is ReconciliationReport & { status: "VERIFIED" } {
  if (report.status !== "VERIFIED") {
    const failures = report.checks
      .filter((check) => !check.passed)
      .map((check) => check.name)
      .join(", ")
    throw new Error(`Migration reconciliation report is not VERIFIED: ${failures}`)
  }
}
