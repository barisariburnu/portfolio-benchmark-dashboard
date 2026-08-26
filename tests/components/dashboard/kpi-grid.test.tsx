import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { KpiGrid } from "@/components/dashboard/kpi-grid"
import { parsePortfolioAnalysis } from "@/lib/api/portfolio-contract"

const metric = { status: "available", value: "10" }
const dividends = { lifetimeNetUSD: "42.5", lifetimeNetTRY: "1530", yearToDateNetUSD: "12.5", yearToDateNetTRY: "450", knownGrossUSD: "50", knownWithholdingUSD: "7.5", bySymbol: [], byType: [], byMonth: [], events: [], qualityIssues: [] }
const analysis = parsePortfolioAnalysis({
  asOf: "2025-12-31", methodVersion: "pure-alternative-v1",
  portfolio: { asOf: "2025-12-31", methodVersion: "pure-alternative-v1", valueUSD: "1234.5", valueTRY: "44444", depositsUSD: "1000", withdrawalsUSD: "0", netContributedUSD: "1000", netContributedTRY: "36000", commissionUSD: "1", cashUSD: "0", gainUSD: "233.5", gainTRY: "8444", simpleReturn: metric, xirr: metric, twr: metric, positions: [], dividends, qualityIssues: [] },
  benchmarks: [{ symbol: "VTI", displayName: "US Market", method: "pure-adjusted-close", units: "4", valueUSD: "1200", valueTRY: "43200", netContributedUSD: "999", commissionUSD: "1", differenceFromPortfolioUSD: "34.5", differenceFromPortfolioTRY: "1244", simpleReturn: metric, xirr: metric, twr: metric, qualityIssues: [] }],
  dividends, qualityIssues: [],
})

describe("KpiGrid", () => {
  it("keeps the approved four-card priority order", () => {
    render(<KpiGrid analysis={analysis} currency="USD" onNavigate={() => undefined} />)
    expect(screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent)).toEqual([
      "Güncel Portföy", "Net Katkı", "Toplam Temettü", "VTI Saf Alternatif",
    ])
  })

  it("uses server-supplied TRY values when TRY is selected", () => {
    render(<KpiGrid analysis={analysis} currency="TRY" onNavigate={() => undefined} />)
    expect(screen.getByText("₺44.444,00")).toBeInTheDocument()
    expect(screen.getByText("₺36.000,00")).toBeInTheDocument()
    expect(screen.getByText("₺1.530,00")).toBeInTheDocument()
    expect(screen.getByText("₺43.200,00")).toBeInTheDocument()
  })
})
