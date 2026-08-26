import { describe, expect, it } from "vitest"

import { calculateTwr, calculateXirr } from "@/domain/portfolio/returns"

describe("money-weighted XIRR", () => {
  it("converges to a deterministic annualized return", () => {
    const result = calculateXirr([
      { marketDate: "2023-01-01", amountUSD: "-1000" },
      { marketDate: "2024-01-01", amountUSD: "1100" },
    ])

    expect(result.status).toBe("available")
    if (result.status === "available") {
      expect(result.value.toFixed(8)).toBe("10.00000000")
    }
  })

  it("uses actual day distances for irregular cash flows", () => {
    const result = calculateXirr([
      { marketDate: "2024-01-01", amountUSD: "-1000" },
      { marketDate: "2024-07-02", amountUSD: "1100" },
    ])

    expect(result.status).toBe("available")
    if (result.status === "available") {
      expect(result.value.gt("20")).toBe(true)
      expect(result.value.lt("22")).toBe(true)
    }
  })

  it("returns an unavailable reason without both cash-flow signs", () => {
    expect(calculateXirr([
      { marketDate: "2024-01-01", amountUSD: "-1000" },
      { marketDate: "2025-01-01", amountUSD: "-100" },
    ])).toEqual({ status: "unavailable", reason: "XIRR requires at least one negative and one positive cash flow" })
  })

  it("returns unavailable when no root can be bracketed", () => {
    const result = calculateXirr([
      { marketDate: "2024-01-01", amountUSD: "-100" },
      { marketDate: "2025-01-01", amountUSD: "200" },
      { marketDate: "2026-01-01", amountUSD: "-150" },
    ])

    expect(result.status).toBe("unavailable")
    if (result.status === "unavailable") expect(result.reason).toMatch(/bracket/i)
  })
})

describe("time-weighted return", () => {
  it("chains subperiod performance while neutralizing an external contribution", () => {
    const result = calculateTwr([
      { openingValueUSD: "100", externalFlowAtStartUSD: "0", closingValueUSD: "110" },
      { openingValueUSD: "110", externalFlowAtStartUSD: "40", closingValueUSD: "165" },
    ])

    expect(result.status).toBe("available")
    if (result.status === "available") {
      expect(result.value.toFixed(8)).toBe("21.00000000")
    }
  })

  it("returns unavailable for an invalid valuation boundary", () => {
    expect(calculateTwr([
      { openingValueUSD: "0", externalFlowAtStartUSD: "0", closingValueUSD: "10" },
    ])).toEqual({ status: "unavailable", reason: "TWR subperiod 1 has a non-positive invested opening value" })
  })
})
