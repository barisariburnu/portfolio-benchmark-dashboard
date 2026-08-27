import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { DividendsPanel } from "@/components/dashboard/dividends-panel"
import { parseDividendSummary } from "@/lib/api/portfolio-contract"

const summary = parseDividendSummary({
  lifetimeNetUSD: "20", yearToDateNetUSD: "20",
  knownGrossUSD: "10", knownWithholdingUSD: "1.5",
  bySymbol: [{ key: "VTI", netUSD: "8.5", grossUSD: "10", withholdingUSD: "1.5" }, { key: "SCHD", netUSD: "11.5", grossUSD: "0", withholdingUSD: "0" }],
  byType: [{ key: "DRIP", netUSD: "8.5" }, { key: "CASH", netUSD: "11.5" }],
  byMonth: [{ key: "2025-01", netUSD: "8.5" }, { key: "2025-02", netUSD: "11.5" }],
  events: [
    { id: "d1", marketDate: "2025-01-15", symbol: "VTI", kind: "DRIP", grossUSD: "10", withholdingUSD: "1.5", netUSD: "8.5" },
    { id: "d2", marketDate: "2025-02-15", symbol: "SCHD", kind: "CASH", netUSD: "11.5" },
  ],
  qualityIssues: [],
})

describe("DividendsPanel", () => {
  it("shows reconciled USD headline, monthly, symbol, type, gross, withholding, and net values", () => {
    render(<DividendsPanel summary={summary} />)
    expect(screen.getByRole("heading", { name: "Temettü Geliri" })).toBeInTheDocument()
    expect(screen.getAllByText("$20.00").length).toBeGreaterThan(0)
    expect(screen.getAllByText("$10.00").length).toBeGreaterThan(0)
    expect(screen.getAllByText("$1.50").length).toBeGreaterThan(0)
    expect(screen.getAllByText(/Ocak 2025/).length).toBeGreaterThan(0)
    expect(screen.getByText(/VTI.*\$8.50/)).toBeInTheDocument()
    expect(screen.getByText(/DRIP.*\$8.50/)).toBeInTheDocument()
  })

  it("labels a legacy net event without inventing gross or withholding", () => {
    render(<DividendsPanel summary={summary} />)
    expect(screen.getAllByText(/Brüt ve stopaj kaydedilmemiş; tutar nettir/).length).toBeGreaterThan(0)
    expect(screen.getAllByText("$11.50").length).toBeGreaterThan(0)
  })

  it("maps period, symbol, and type controls without recalculating totals locally", () => {
    const onFiltersChange = vi.fn()
    render(<DividendsPanel filters={{ from: "2025-01-01", to: "2025-12-31", symbol: "", kind: "ALL" }} onFiltersChange={onFiltersChange} summary={summary} />)

    fireEvent.change(screen.getByLabelText("Sembol"), { target: { value: "vti" } })
    expect(onFiltersChange).toHaveBeenLastCalledWith({ from: "2025-01-01", to: "2025-12-31", symbol: "vti", kind: "ALL" })

    fireEvent.change(screen.getByLabelText("Temettü türü"), { target: { value: "DRIP" } })
    expect(onFiltersChange).toHaveBeenLastCalledWith({ from: "2025-01-01", to: "2025-12-31", symbol: "", kind: "DRIP" })
  })
})
