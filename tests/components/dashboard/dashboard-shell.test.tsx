import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { DashboardShell } from "@/components/dashboard/dashboard-shell"
import { ApiError } from "@/lib/api/client"
import { parsePortfolioAnalysis } from "@/lib/api/portfolio-contract"
import type { DashboardTab } from "@/hooks/use-dashboard-filters"

const metric = { status: "available", value: "10" }
const dividends = { lifetimeNetUSD: "20", yearToDateNetUSD: "5", knownGrossUSD: "10", knownWithholdingUSD: "1.5", bySymbol: [], byType: [], byMonth: [], events: [], qualityIssues: [] }
const analysis = parsePortfolioAnalysis({
  asOf: "2025-12-31", methodVersion: "pure-alternative-v1",
  portfolio: { asOf: "2025-12-31", methodVersion: "pure-alternative-v1", valueUSD: "1200", depositsUSD: "1000", withdrawalsUSD: "0", netContributedUSD: "1000", commissionUSD: "1", cashUSD: "0", gainUSD: "200", simpleReturn: metric, xirr: metric, twr: metric, positions: [], dividends, qualityIssues: [] },
  benchmarks: [{ id: "benchmark-vti", status: "available", symbol: "VTI", displayName: "US Market", method: "pure-adjusted-close", units: "4", valueUSD: "1200", netContributedUSD: "999", commissionUSD: "1", differenceFromPortfolioUSD: "0", simpleReturn: metric, xirr: metric, twr: metric, qualityIssues: [] }],
  dividends, qualityIssues: [],
})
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
const emptyBenchmarkAnalysis = parsePortfolioAnalysis({ ...analysis, benchmarks: [] })
let currentAnalysis = analysis
let portfolioError: Error | null = null
let portfolioIsError = false
let portfolioHasCachedData = false
let portfolioIsFetching = false
let seriesError: Error | null = null
let seriesIsLoading = true
const portfolioRefetch = vi.fn()
const seriesRefetch = vi.fn()

let activeTab: DashboardTab = "overview"
const setActiveTab = vi.fn()

vi.mock("@/hooks/use-dashboard-filters", () => ({
  useDashboardFilters: () => ({ activeTab, setActiveTab }),
}))
vi.mock("@/hooks/use-portfolio-analysis", () => ({
  usePortfolioAnalysis: () => ({
    data: portfolioIsError && !portfolioHasCachedData ? undefined : currentAnalysis,
    error: portfolioError,
    isLoading: false,
    isError: portfolioIsError,
    isFetching: portfolioIsFetching,
    refetch: portfolioRefetch,
  }),
  usePortfolioTimeseries: () => ({ data: undefined, error: seriesError, isLoading: seriesIsLoading, isFetching: false, refetch: seriesRefetch }),
}))
vi.mock("@/hooks/use-dividend-summary", () => ({
  useDividendSummary: () => ({ data: analysis.dividends, isLoading: false, isError: false, isFetching: false }),
}))
vi.mock("@/hooks/use-source-events", () => ({
  useSourceEvents: () => ({ data: [], isLoading: false, isError: false, isFetching: false }),
}))

function renderShell() {
  return render(<QueryClientProvider client={new QueryClient()}><DashboardShell /></QueryClientProvider>)
}

describe("DashboardShell", () => {
  beforeEach(() => {
    activeTab = "overview"
    currentAnalysis = analysis
    portfolioError = null
    portfolioIsError = false
    portfolioHasCachedData = false
    portfolioIsFetching = false
    seriesError = null
    seriesIsLoading = true
    portfolioRefetch.mockReset()
    seriesRefetch.mockReset()
    setActiveTab.mockClear()
  })

  it("retries only the failed portfolio query", async () => {
    portfolioIsError = true
    portfolioError = new ApiError("Gerekli piyasa verisi bulunamadı.", 422, {
      qualityIssues: [{
        code: "MISSING_PRICE",
        message: "No allowed BALI observation",
        requestedDate: "2025-01-03",
        symbol: "BALI",
      }],
    })

    renderShell()

    expect(screen.getByText("Veriler yüklenemedi")).toBeInTheDocument()
    expect(screen.getByText(/BALI için 3 Ocak 2025 tarihinde izin verilen piyasa verisi bulunamadı\./)).toBeInTheDocument()
    expect(screen.getByText(/Veri kaynağını kontrol edip yeniden deneyin\./)).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Yeniden Dene" }))
    expect(portfolioRefetch).toHaveBeenCalledOnce()
    expect(seriesRefetch).not.toHaveBeenCalled()
  })

  it("retries only the failed performance query", async () => {
    seriesIsLoading = false
    seriesError = new Error("Performans serisi yüklenemedi.")

    renderShell()

    expect(screen.getByText("Performans serisi yüklenemedi.")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Yeniden Dene" }))
    expect(seriesRefetch).toHaveBeenCalledOnce()
    expect(portfolioRefetch).not.toHaveBeenCalled()
  })

  it("keeps cached dashboard regions available and localizes a portfolio refresh failure", async () => {
    portfolioIsError = true
    portfolioHasCachedData = true
    portfolioError = new Error("Portföy yenilenemedi.")
    activeTab = "benchmark"

    renderShell()

    expect(screen.getByRole("button", { name: "Benchmarkları Yönet" })).toBeInTheDocument()
    expect(screen.getByText("Portföy yenilenemedi.")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Yeniden Dene" }))
    expect(portfolioRefetch).toHaveBeenCalledOnce()
    expect(seriesRefetch).not.toHaveBeenCalled()
  })

  it("keeps the initial real dashboard loaded when its primary benchmark is unavailable", () => {
    currentAnalysis = unavailableAnalysis

    renderShell()

    expect(screen.getByRole("heading", { name: "Güncel Portföy" })).toBeInTheDocument()
    expect(screen.getByRole("heading", { name: "MISSING Saf Alternatif" })).toBeInTheDocument()
    expect(screen.getByText(/MISSING için 31 Aralık 2025 tarihinde/)).toBeInTheDocument()
    expect(screen.queryByText("Veriler yüklenemedi")).not.toBeInTheDocument()
  })

  it("retries an unavailable benchmark KPI through only the portfolio query", async () => {
    currentAnalysis = unavailableAnalysis

    renderShell()

    await userEvent.click(screen.getByRole("button", {
      name: "Benchmark KPI verisini yeniden dene",
    }))
    expect(portfolioRefetch).toHaveBeenCalledOnce()
    expect(seriesRefetch).not.toHaveBeenCalled()
  })

  it("retries an unavailable benchmark table through only the portfolio query", async () => {
    activeTab = "benchmark"
    currentAnalysis = unavailableAnalysis

    renderShell()

    await userEvent.click(screen.getByRole("button", {
      name: "Benchmark tablosu verisini yeniden dene",
    }))
    expect(portfolioRefetch).toHaveBeenCalledOnce()
    expect(seriesRefetch).not.toHaveBeenCalled()
  })

  it("keeps a valid empty benchmark configuration distinct from retryable unavailability", () => {
    activeTab = "benchmark"
    currentAnalysis = emptyBenchmarkAnalysis

    renderShell()

    expect(screen.getAllByText("Benchmark karşılaştırması isteğe bağlıdır.").length)
      .toBeGreaterThan(0)
    expect(screen.queryByRole("button", {
      name: /Benchmark (KPI|tablosu) verisini yeniden dene/,
    })).not.toBeInTheDocument()
  })

  it("passes portfolio refetch activity to the localized retry state", () => {
    portfolioIsError = true
    portfolioHasCachedData = true
    portfolioIsFetching = true
    portfolioError = new Error("Portföy yenilenemedi.")

    renderShell()

    const retry = screen.getByRole("button", { name: "Yeniden deneniyor..." })
    expect(retry).toBeDisabled()
    expect(retry).toHaveAttribute("aria-busy", "true")
  })

  it("exposes all five detail destinations and the valuation date", () => {
    renderShell()
    for (const label of ["Özet", "Varlıklar", "Temettüler", "Benchmark", "İşlemler"]) {
      expect(screen.getByRole("tab", { name: label })).toBeInTheDocument()
    }
    expect(screen.getByText("Veri tarihi: 31 Aralık 2025")).toBeInTheDocument()
  })

  it.each([
    ["assets", "Açık Varlıklar"],
    ["dividends", "Temettü Geliri"],
    ["benchmark", "Saf Alternatifler"],
    ["transactions", "İşlem Geçmişi"],
  ] as const)("renders the real %s panel", (tab, heading) => {
    activeTab = tab
    renderShell()
    expect(screen.getByRole("heading", { name: heading })).toBeInTheDocument()
  })

  it("opens the event dialog from the primary action", async () => {
    renderShell()
    await userEvent.click(screen.getByRole("button", { name: "İşlem Ekle" }))
    expect(screen.getByRole("dialog", { name: "Yeni İşlem" })).toBeInTheDocument()
  })

  it("opens the first-event dialog for an empty portfolio", async () => {
    currentAnalysis = parsePortfolioAnalysis({
      ...analysis,
      portfolio: {
        ...analysis.portfolio,
        valueUSD: "0",
        depositsUSD: "0",
        netContributedUSD: "0",
        gainUSD: "0",
        positions: [],
      },
      dividends: { ...analysis.dividends, lifetimeNetUSD: "0", yearToDateNetUSD: "0" },
    })

    renderShell()
    await userEvent.click(screen.getByRole("button", { name: "İşlem Ekle" }))
    expect(screen.getByRole("dialog", { name: "Yeni İşlem" })).toBeInTheDocument()
  })

  it("connects dividend filters to the server-backed dividend region", () => {
    activeTab = "dividends"
    renderShell()
    expect(screen.getByLabelText("Sembol")).toBeInTheDocument()
    expect(screen.getByLabelText("Temettü türü")).toBeInTheDocument()
  })
})
