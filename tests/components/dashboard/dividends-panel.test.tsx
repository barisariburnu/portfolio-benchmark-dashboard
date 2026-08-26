import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { DividendsPanel } from "@/components/dashboard/dividends-panel"
import { parseDividendSummary } from "@/lib/api/portfolio-contract"

const summary = parseDividendSummary({
  lifetimeNetUSD: "20", lifetimeNetTRY: "720", yearToDateNetUSD: "20", yearToDateNetTRY: "720",
  knownGrossUSD: "10", knownWithholdingUSD: "1.5",
  bySymbol: [{ key: "VTI", netUSD: "8.5", netTRY: "306", grossUSD: "10", withholdingUSD: "1.5" }, { key: "SCHD", netUSD: "11.5", netTRY: "414", grossUSD: "0", withholdingUSD: "0" }],
  byType: [{ key: "DRIP", netUSD: "8.5", netTRY: "306" }, { key: "CASH", netUSD: "11.5", netTRY: "414" }],
  byMonth: [{ key: "2025-01", netUSD: "8.5", netTRY: "306" }, { key: "2025-02", netUSD: "11.5", netTRY: "414" }],
  events: [
    { id: "d1", marketDate: "2025-01-15", symbol: "VTI", kind: "DRIP", grossUSD: "10", withholdingUSD: "1.5", netUSD: "8.5", netTRY: "306", fxMarketDate: "2025-01-15", fxRate: "36" },
    { id: "d2", marketDate: "2025-02-15", symbol: "SCHD", kind: "CASH", netUSD: "11.5", netTRY: "414", fxMarketDate: "2025-02-17", fxRate: "36" },
  ],
  qualityIssues: [],
})

describe("DividendsPanel", () => {
  it("shows reconciled headline, monthly, symbol, type, gross, withholding, net, and TRY values", () => {
    render(<DividendsPanel currency="USD" summary={summary} />)
    expect(screen.getByRole("heading", { name: "Temettü Geliri" })).toBeInTheDocument()
    expect(screen.getAllByText("$20.00").length).toBeGreaterThan(0)
    expect(screen.getAllByText("$10.00").length).toBeGreaterThan(0)
    expect(screen.getAllByText("$1.50").length).toBeGreaterThan(0)
    expect(screen.getAllByText(/Ocak 2025/).length).toBeGreaterThan(0)
    expect(screen.getByText(/VTI.*\$8.50/)).toBeInTheDocument()
    expect(screen.getByText(/DRIP.*\$8.50/)).toBeInTheDocument()
  })

  it("labels a legacy net event without inventing gross or withholding", () => {
    render(<DividendsPanel currency="TRY" summary={summary} />)
    expect(screen.getAllByText(/Brüt ve stopaj kaydedilmemiş; tutar nettir/).length).toBeGreaterThan(0)
    expect(screen.getAllByText("₺414,00").length).toBeGreaterThan(0)
  })

  it("maps period, symbol, and type controls without recalculating totals locally", () => {
    const onFiltersChange = vi.fn()
    render(<DividendsPanel currency="USD" filters={{ from: "2025-01-01", to: "2025-12-31", symbol: "", kind: "ALL" }} onFiltersChange={onFiltersChange} summary={summary} />)

    fireEvent.change(screen.getByLabelText("Sembol"), { target: { value: "vti" } })
    expect(onFiltersChange).toHaveBeenLastCalledWith({ from: "2025-01-01", to: "2025-12-31", symbol: "vti", kind: "ALL" })

    fireEvent.change(screen.getByLabelText("Temettü türü"), { target: { value: "DRIP" } })
    expect(onFiltersChange).toHaveBeenLastCalledWith({ from: "2025-01-01", to: "2025-12-31", symbol: "", kind: "DRIP" })
  })
})
