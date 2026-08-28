import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { KpiGrid } from "@/components/dashboard/kpi-grid"
import { parsePortfolioAnalysis } from "@/lib/api/portfolio-contract"

const metric = { status: "available", value: "10" }
const dividends = { lifetimeNetUSD: "42.5", yearToDateNetUSD: "12.5", knownGrossUSD: "50", knownWithholdingUSD: "7.5", bySymbol: [], byType: [], byMonth: [], events: [], qualityIssues: [] }
const analysis = parsePortfolioAnalysis({
  asOf: "2025-12-31", methodVersion: "pure-alternative-v1",
  portfolio: { asOf: "2025-12-31", methodVersion: "pure-alternative-v1", valueUSD: "1234.5", depositsUSD: "1000", withdrawalsUSD: "0", netContributedUSD: "1000", commissionUSD: "1", cashUSD: "0", gainUSD: "233.5", simpleReturn: metric, xirr: metric, twr: metric, positions: [], dividends, qualityIssues: [] },
  benchmarks: [{ id: "benchmark-vti", status: "available", symbol: "VTI", displayName: "US Market", method: "pure-adjusted-close", units: "4", valueUSD: "1200", netContributedUSD: "999", commissionUSD: "1", differenceFromPortfolioUSD: "34.5", simpleReturn: metric, xirr: metric, twr: metric, qualityIssues: [] }],
  dividends, qualityIssues: [],
})
const emptyAnalysis = parsePortfolioAnalysis({ ...analysis, benchmarks: [] })
const unavailableAnalysis = parsePortfolioAnalysis({
  ...analysis,
  benchmarks: [{
    id: "benchmark-missing",
    status: "unavailable",
    symbol: "MISSING",
    displayName: "Missing benchmark",
    method: "pure-adjusted-close",
    qualityIssues: [{
      code: "UNSUPPORTED_TOTAL_RETURN",
      message: "No permitted observation is available for MISSING on 2025-12-31",
      requestedDate: "2025-12-31",
      symbol: "MISSING",
    }],
  }],
})

describe("KpiGrid", () => {
  it("keeps the approved four-card priority order", () => {
    render(<KpiGrid analysis={analysis} onNavigate={() => undefined} />)
    expect(screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent)).toEqual([
      "Güncel Portföy", "Net Katkı", "Toplam Temettü", "VTI Saf Alternatif",
    ])
  })

  it("renders every monetary headline in USD", () => {
    render(<KpiGrid analysis={analysis} onNavigate={() => undefined} />)
    expect(screen.getByText("$1,234.50")).toBeInTheDocument()
    expect(screen.getByText("$1,000.00")).toBeInTheDocument()
    expect(screen.getByText("$42.50")).toBeInTheDocument()
    expect(screen.getByText("$1,200.00")).toBeInTheDocument()
  })

  it("names the valid no-benchmark state without inventing a numeric value", () => {
    render(<KpiGrid analysis={emptyAnalysis} onNavigate={() => undefined} />)

    expect(screen.getByText("Benchmark seçilmedi")).toBeInTheDocument()
    expect(screen.queryAllByText("Kullanılamıyor")).toHaveLength(0)
  })

  it("localizes a configured unavailable primary benchmark instead of treating it as empty", () => {
    render(<KpiGrid analysis={unavailableAnalysis} onNavigate={() => undefined} />)

    expect(screen.getByRole("heading", { name: "MISSING Saf Alternatif" })).toBeInTheDocument()
    expect(screen.getByText(
      "MISSING için 31 Aralık 2025 tarihinde düzeltilmiş toplam getiri verisi bulunamadı.",
    )).toBeInTheDocument()
    expect(screen.getByText("Kullanılamıyor")).toBeInTheDocument()
    expect(screen.queryByText("Benchmark seçilmedi")).not.toBeInTheDocument()
  })
})
