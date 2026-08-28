import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { BenchmarksPanel } from "@/components/dashboard/benchmarks-panel"
import { parsePortfolioAnalysis } from "@/lib/api/portfolio-contract"

const metric = { status: "available", value: "10" }
const dividends = { lifetimeNetUSD: "0", yearToDateNetUSD: "0", knownGrossUSD: "0", knownWithholdingUSD: "0", bySymbol: [], byType: [], byMonth: [], events: [], qualityIssues: [] }
const analysis = parsePortfolioAnalysis({
  asOf: "2025-12-31", methodVersion: "pure-alternative-v1",
  portfolio: { asOf: "2025-12-31", methodVersion: "pure-alternative-v1", valueUSD: "1234.5", depositsUSD: "1000", withdrawalsUSD: "0", netContributedUSD: "1000", commissionUSD: "1", cashUSD: "0", gainUSD: "233.5", simpleReturn: metric, xirr: metric, twr: { status: "unavailable", reason: "insufficient series" }, positions: [], dividends, qualityIssues: [] },
  benchmarks: [{ id: "benchmark-vti", status: "available", symbol: "VTI", displayName: "US Market", method: "pure-adjusted-close", units: "4", valueUSD: "1200", netContributedUSD: "999", commissionUSD: "1", differenceFromPortfolioUSD: "34.5", simpleReturn: { status: "available", value: "20" }, xirr: { status: "available", value: "18" }, twr: { status: "unavailable", reason: "not enough points" }, qualityIssues: [] }],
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

describe("BenchmarksPanel", () => {
  it("shows capital, value, simple return, XIRR, TWR, difference, and pure method", () => {
    render(<BenchmarksPanel analysis={analysis} />)
    expect(screen.getByRole("heading", { name: "Saf Alternatifler" })).toBeInTheDocument()
    expect(screen.getByText(/Düzeltilmiş kapanış/)).toBeInTheDocument()
    expect(screen.getByText("$999.00")).toBeInTheDocument()
    expect(screen.getByText("$1,200.00")).toBeInTheDocument()
    expect(screen.getByText("+20.00%")).toBeInTheDocument()
    expect(screen.getByText("+18.00%")).toBeInTheDocument()
    expect(screen.getByText("Kullanılamıyor")).toBeInTheDocument()
    expect(screen.getByText("+$34.50")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Benchmarkları Yönet" })).toBeInTheDocument()
  })

  it("renders a purposeful optional-comparison state instead of an empty table", () => {
    render(<BenchmarksPanel analysis={emptyAnalysis} />)

    expect(screen.getByText("Benchmark karşılaştırması isteğe bağlıdır."))
      .toBeInTheDocument()
    expect(screen.queryByRole("table")).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Benchmarkları Yönet" })).toBeInTheDocument()
  })

  it("renders a configured unavailable benchmark with identity and dated context", () => {
    render(<BenchmarksPanel analysis={unavailableAnalysis} />)

    expect(screen.getByRole("table")).toBeInTheDocument()
    expect(screen.getByText("MISSING")).toBeInTheDocument()
    expect(screen.getByText("Missing benchmark")).toBeInTheDocument()
    expect(screen.getByText(
      "MISSING için 31 Aralık 2025 tarihinde düzeltilmiş toplam getiri verisi bulunamadı.",
    )).toBeInTheDocument()
    expect(screen.queryByText("Benchmark karşılaştırması isteğe bağlıdır.")).not.toBeInTheDocument()
  })
})
