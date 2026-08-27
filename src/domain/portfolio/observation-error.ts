import type { QualityIssue } from "./quality"

export class UnavailableObservationError extends Error {
  readonly issues: readonly QualityIssue[]

  constructor(issues: readonly QualityIssue[]) {
    if (issues.length === 0) {
      throw new TypeError("Unavailable observation error requires at least one quality issue")
    }
    const first = issues[0]
    const subject = first.symbol ?? first.pair ?? "observation"
    super(`Required observation is unavailable: ${subject} on ${first.requestedDate}`)
    this.name = "UnavailableObservationError"
    this.issues = issues.map((issue) => ({ ...issue }))
  }
}

export function sanitizedObservationIssues(
  error: UnavailableObservationError,
): QualityIssue[] {
  return error.issues.map((issue) => ({
    code: issue.code,
    message: issue.message,
    requestedDate: issue.requestedDate,
    ...(issue.effectiveDate ? { effectiveDate: issue.effectiveDate } : {}),
    ...(issue.symbol ? { symbol: issue.symbol } : {}),
    ...(issue.pair ? { pair: issue.pair } : {}),
  }))
}
