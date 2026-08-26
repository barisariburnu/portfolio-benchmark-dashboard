import { describe, expect, it } from "vitest"

import { filterPointsByRange } from "@/components/dashboard/performance-explorer"

const points = [
  { marketDate: "2025-08-25" },
  { marketDate: "2026-01-02" },
  { marketDate: "2026-03-16" },
  { marketDate: "2026-08-26" },
]

describe("performance explorer date ranges", () => {
  it("filters relative ranges from the latest available market date", () => {
    expect(filterPointsByRange(points, "6M").map((point) => point.marketDate)).toEqual([
      "2026-03-16",
      "2026-08-26",
    ])
    expect(filterPointsByRange(points, "YTD").map((point) => point.marketDate)).toEqual([
      "2026-01-02",
      "2026-03-16",
      "2026-08-26",
    ])
  })

  it("keeps every point for the full range", () => {
    expect(filterPointsByRange(points, "ALL")).toEqual(points)
  })
})
