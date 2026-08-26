import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { EventDialog } from "@/components/events/event-dialog"
import { parsePortfolioAnalysis } from "@/lib/api/portfolio-contract"

vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => false }))

const metric = { status: "available", value: "10" }
const dividends = { lifetimeNetUSD: "0", yearToDateNetUSD: "0", knownGrossUSD: "0", knownWithholdingUSD: "0", bySymbol: [], byType: [], byMonth: [], events: [], qualityIssues: [] }
const analysis = parsePortfolioAnalysis({
  asOf: "2025-12-31", methodVersion: "pure-alternative-v1",
  portfolio: { asOf: "2025-12-31", methodVersion: "pure-alternative-v1", valueUSD: "100", depositsUSD: "100", withdrawalsUSD: "0", netContributedUSD: "100", commissionUSD: "0", cashUSD: "50", gainUSD: "0", simpleReturn: metric, xirr: metric, twr: metric, positions: [{ symbol: "VTI", quantity: "1", averageCostUSD: "50", costBasisUSD: "50", currentPriceUSD: "50", valueUSD: "50", gainUSD: "0", simpleReturn: "0", allocation: "50", lots: [] }], dividends, qualityIssues: [] },
  benchmarks: [], dividends, qualityIssues: [],
})

describe("EventDialog", () => {
  it("routes event types inside an accessible desktop dialog", () => {
    render(<QueryClientProvider client={new QueryClient()}><EventDialog analysis={analysis} onOpenChange={vi.fn()} open /></QueryClientProvider>)
    expect(screen.getByRole("dialog", { name: "Yeni İşlem" })).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText("İşlem türü"), { target: { value: "dividend" } })
    expect(screen.getByLabelText("Net temettü (USD)")).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText("İşlem türü"), { target: { value: "sale" } })
    expect(screen.getByLabelText("Satılacak adet")).toBeInTheDocument()
  })
})
