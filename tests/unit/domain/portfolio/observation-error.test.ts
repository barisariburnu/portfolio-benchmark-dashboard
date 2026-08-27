import { describe, expect, it } from "vitest"

import { UnavailableObservationError } from "@/domain/portfolio/observation-error"

describe("UnavailableObservationError", () => {
  it("carries sanitized non-empty quality issues for route propagation", () => {
    const issues = [{
      code: "MISSING_FX" as const,
      message: "No permitted USDTRY observation",
      requestedDate: "2026-08-27",
      pair: "USDTRY" as const,
    }]

    const error = new UnavailableObservationError(issues)

    expect(error).toBeInstanceOf(Error)
    expect(error.name).toBe("UnavailableObservationError")
    expect(error.issues).toEqual(issues)
    expect(error.message).toMatch(/USDTRY|observation/i)
  })

  it("rejects an empty issue collection", () => {
    expect(() => new UnavailableObservationError([])).toThrow(/issue/i)
  })
})
