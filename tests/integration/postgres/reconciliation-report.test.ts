import Ajv2020 from "ajv/dist/2020"
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { describe, expect, it } from "vitest"

import {
  REQUIRED_RECONCILIATION_CHECKS,
  assertReconciliationReport,
  buildReconciliationReport,
} from "@/services/migration/reconciliation-report"

const schema = JSON.parse(readFileSync(resolve(
  "specs/002-postgres-security-migration/contracts/reconciliation-report.schema.json",
), "utf8"))

const ajv = new Ajv2020({ allErrors: true, strict: true })
ajv.addFormat("date-time", (value: string) => Number.isFinite(Date.parse(value)))
const validate = ajv.compile(schema)

describe("migration reconciliation report", () => {
  it("emits a JSON-schema-valid VERIFIED report containing every required check", () => {
    const report = buildReconciliationReport({
      runId: "migration-fixture-run",
      sourceSha256: "a".repeat(64),
      startedAt: "2026-08-26T10:00:00.000Z",
      finishedAt: "2026-08-26T10:00:01.000Z",
      checks: REQUIRED_RECONCILIATION_CHECKS.map((name) => ({
        name,
        source: "1.000000",
        target: "1.000000",
        tolerance: "0",
        passed: true,
      })),
    })

    expect(validate(report), JSON.stringify(validate.errors)).toBe(true)
    expect(report.status).toBe("VERIFIED")
    expect(() => assertReconciliationReport(report)).not.toThrow()
  })

  it("rejects missing, duplicated, failed, and schema-invalid checks", () => {
    const validChecks = REQUIRED_RECONCILIATION_CHECKS.map((name) => ({
      name,
      source: 1,
      target: 1,
      tolerance: "0",
      passed: true,
    }))

    expect(() => buildReconciliationReport({
      runId: "missing",
      sourceSha256: "b".repeat(64),
      startedAt: "2026-08-26T10:00:00.000Z",
      finishedAt: "2026-08-26T10:00:01.000Z",
      checks: validChecks.slice(1),
    })).toThrow(/missing required check/i)

    expect(() => buildReconciliationReport({
      runId: "duplicate",
      sourceSha256: "c".repeat(64),
      startedAt: "2026-08-26T10:00:00.000Z",
      finishedAt: "2026-08-26T10:00:01.000Z",
      checks: [...validChecks, validChecks[0]],
    })).toThrow(/duplicate check/i)

    const failed = buildReconciliationReport({
      runId: "failed",
      sourceSha256: "d".repeat(64),
      startedAt: "2026-08-26T10:00:00.000Z",
      finishedAt: "2026-08-26T10:00:01.000Z",
      checks: validChecks.map((check, index) => index === 0 ? { ...check, passed: false } : check),
    })
    expect(failed.status).toBe("FAILED")
    expect(() => assertReconciliationReport(failed)).toThrow(/not verified/i)

    expect(validate({ ...failed, sourceSha256: "secret-or-invalid" })).toBe(false)
  })
})
