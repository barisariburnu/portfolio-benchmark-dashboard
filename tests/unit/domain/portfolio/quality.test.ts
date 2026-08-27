import { describe, expect, it } from "vitest"

import { selectObservation } from "@/domain/portfolio/quality"

const observations = [
  { marketDate: "2025-01-06", value: "106", freshness: "FRESH" as const },
  { marketDate: "2025-01-03", value: "103", freshness: "FRESH" as const },
  { marketDate: "2025-01-02", value: "102", freshness: "FRESH" as const },
]

describe("dated observation quality", () => {
  it("selects an exact event-date observation", () => {
    const result = selectObservation({
      mode: "EVENT",
      requestedDate: "2025-01-03",
      observations,
      missingCode: "MISSING_PRICE",
      symbol: "VTI",
    })

    expect(result.status).toBe("available")
    if (result.status === "available") {
      expect(result.observation.value).toBe("103")
      expect(result.effectiveDate).toBe("2025-01-03")
      expect(result.relation).toBe("EXACT")
      expect(result.qualityIssues).toEqual([])
    }
  })

  it("uses the first subsequent trading day for an event and never the absolute-nearest prior date", () => {
    const result = selectObservation({
      mode: "EVENT",
      requestedDate: "2025-01-04",
      observations,
      missingCode: "MISSING_PRICE",
      symbol: "VTI",
    })

    expect(result.status).toBe("available")
    if (result.status === "available") {
      expect(result.effectiveDate).toBe("2025-01-06")
      expect(result.relation).toBe("NEXT_TRADING_DAY")
      expect(result.qualityIssues.map((issue) => issue.code)).toEqual(["FALLBACK_DATE"])
    }
  })

  it("uses the latest observation on or before a valuation date and never a future date", () => {
    const result = selectObservation({
      mode: "VALUATION",
      requestedDate: "2025-01-05",
      observations,
      missingCode: "MISSING_PRICE",
      symbol: "VTI",
    })

    expect(result.status).toBe("available")
    if (result.status === "available") {
      expect(result.effectiveDate).toBe("2025-01-03")
      expect(result.relation).toBe("PRIOR_VALUATION_DATE")
      expect(result.qualityIssues.map((issue) => issue.code)).toEqual(["FALLBACK_DATE"])
    }
  })

  it("tags stale observations in addition to any fallback", () => {
    const result = selectObservation({
      mode: "VALUATION",
      requestedDate: "2025-01-05",
      observations: [{ marketDate: "2025-01-03", value: "103", freshness: "STALE" }],
      missingCode: "MISSING_PRICE",
      symbol: "VTI",
    })

    expect(result.status).toBe("available")
    if (result.status === "available") {
      expect(result.qualityIssues.map((issue) => issue.code)).toEqual(["FALLBACK_DATE", "STALE"])
    }
  })

  it("returns an explicit unavailable result when no permitted observation exists", () => {
    const result = selectObservation({
      mode: "EVENT",
      requestedDate: "2025-01-04",
      observations: [{ marketDate: "2025-01-03", value: "103", freshness: "FRESH" }],
      missingCode: "MISSING_PRICE",
      symbol: "VTI",
      maxDistanceDays: 10,
    })

    expect(result).toEqual({
      status: "unavailable",
      requestedDate: "2025-01-04",
      qualityIssues: [
        {
          code: "MISSING_PRICE",
          message: "No permitted observation is available for VTI on 2025-01-04",
          requestedDate: "2025-01-04",
          symbol: "VTI",
        },
      ],
    })
  })

  it("does not use a fallback outside the declared distance", () => {
    const result = selectObservation({
      mode: "EVENT",
      requestedDate: "2025-01-04",
      observations: [{ marketDate: "2025-01-20", value: "120", freshness: "FRESH" }],
      missingCode: "MISSING_PRICE",
      maxDistanceDays: 10,
    })

    expect(result.status).toBe("unavailable")
  })
})
