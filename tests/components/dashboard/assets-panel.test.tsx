import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { AssetsPanel } from "@/components/dashboard/assets-panel"
import { parsePortfolioAnalysis } from "@/lib/api/portfolio-contract"

const metric = { status: "available", value: "10" }
const dividends = { lifetimeNetUSD: "0", yearToDateNetUSD: "0", knownGrossUSD: "0", knownWithholdingUSD: "0", bySymbol: [], byType: [], byMonth: [], events: [], qualityIssues: [] }
const analysis = parsePortfolioAnalysis({
  asOf: "2025-12-31", methodVersion: "pure-alternative-v1",
  portfolio: {
    asOf: "2025-12-31", methodVersion: "pure-alternative-v1", valueUSD: "1250", valueTRY: "45000",
    depositsUSD: "1000", withdrawalsUSD: "0", netContributedUSD: "1000", commissionUSD: "1", cashUSD: "0",
    gainUSD: "250", simpleReturn: metric, xirr: metric, twr: metric, dividends, qualityIssues: [],
    positions: [{
      symbol: "VTI", quantity: "5", averageCostUSD: "200", costBasisUSD: "1000", currentPriceUSD: "250",
      valueUSD: "1250", valueTRY: "45000", gainUSD: "250", simpleReturn: "25", allocation: "100", lots: [],
    }],
  },
  benchmarks: [], dividends, qualityIssues: [],
})

describe("AssetsPanel", () => {
  it("shows server-provided quantity, average cost, value, allocation, and return", () => {
    render(<AssetsPanel analysis={analysis} currency="USD" />)

    expect(screen.getByRole("heading", { name: "Açık Varlıklar" })).toBeInTheDocument()
    expect(screen.getAllByText("VTI").length).toBeGreaterThan(0)
    expect(screen.getAllByText("5").length).toBeGreaterThan(0)
    expect(screen.getAllByText("$200.00").length).toBeGreaterThan(0)
    expect(screen.getAllByText("$1,250.00").length).toBeGreaterThan(0)
    expect(screen.getAllByText("100.00%").length).toBeGreaterThan(0)
    expect(screen.getAllByText("+25.00%").length).toBeGreaterThan(0)
  })
})
