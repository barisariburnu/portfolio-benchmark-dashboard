import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { PerformanceExplorer } from "@/components/dashboard/performance-explorer"
import type { PerformanceSeriesDto } from "@/lib/api/portfolio-contract"

const series: PerformanceSeriesDto = {
  points: [
    { marketDate: "2025-01-02", portfolio: { status: "available", valueUSD: "100", simpleReturn: "0" }, benchmarks: { VTI: { status: "available", valueUSD: "99", simpleReturn: "-1" } }, qualityIssues: [] },
    { marketDate: "2025-01-03", portfolio: { status: "available", valueUSD: "110", simpleReturn: "10" }, benchmarks: { VTI: { status: "available", valueUSD: "105", simpleReturn: "5" } }, qualityIssues: [] },
  ],
  markers: [{ id: "f1", marketDate: "2025-01-02", kind: "DEPOSIT" }],
  portfolioTwr: { status: "available", value: "10" }, benchmarkTwrs: { VTI: { status: "available", value: "5" } }, qualityIssues: [],
}

describe("PerformanceExplorer", () => {
  it("offers value/return and range filters with an accessible series summary", async () => {
    render(<PerformanceExplorer series={series} />)
    expect(screen.getByRole("heading", { name: "Portföy ve Saf Alternatifler" })).toBeInTheDocument()
    expect(screen.getByText(/Portföy son değeri.*\$110.00/)).toBeInTheDocument()
    expect(screen.getByText(/2 Ocak 2025.*Katkı/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole("radio", { name: "Getiri" }))
    expect(screen.getByText(/Portföy son getirisi.*\+10.00%/)).toBeInTheDocument()
  })

  it("renders the USD return series", async () => {
    render(<PerformanceExplorer series={series} />)
    await userEvent.click(screen.getByRole("radio", { name: "Getiri" }))
    expect(screen.getByText(/Portföy son getirisi.*\+10.00%/)).toBeInTheDocument()
  })

  it("renders only the portfolio line when the benchmark record is empty", () => {
    const portfolioOnly: PerformanceSeriesDto = {
      ...series,
      points: series.points.map((point) => ({ ...point, benchmarks: {} })),
      benchmarkTwrs: {},
    }

    render(<PerformanceExplorer series={portfolioOnly} />)

    expect(screen.getByText("Grafik serileri: Portföy.")).toBeInTheDocument()
  })

  it("preserves the persisted benchmark property order in the chart", () => {
    const persistedOrder: PerformanceSeriesDto = {
      ...series,
      points: series.points.map((point) => ({
        ...point,
        benchmarks: {
          QQQ: { status: "available", valueUSD: "101", simpleReturn: "1" },
          SPY: { status: "available", valueUSD: "99", simpleReturn: "-1" },
        },
      })),
      benchmarkTwrs: {
        QQQ: { status: "available", value: "1" },
        SPY: { status: "available", value: "-1" },
      },
    }

    render(
      <PerformanceExplorer
        benchmarkOrder={["QQQ", "SPY"]}
        series={{
          ...persistedOrder,
          points: persistedOrder.points.map((point) => ({
            ...point,
            benchmarks: {
              SPY: point.benchmarks.SPY,
              QQQ: point.benchmarks.QQQ,
            },
          })),
        }}
      />,
    )

    expect(screen.getByText("Grafik serileri: Portföy, QQQ, SPY.")).toBeInTheDocument()
  })

  it("shows typed benchmark-only chart issues and retries only the performance query", async () => {
    const onRetry = vi.fn()
    const unavailableSeries: PerformanceSeriesDto = {
      ...series,
      points: series.points.map((point) => ({
        ...point,
        benchmarks: {
          MISSING: {
            status: "unavailable",
            reason: "Required observation is unavailable",
            qualityIssues: [{
              code: "UNSUPPORTED_TOTAL_RETURN",
              message: "No permitted observation is available for MISSING on 2025-01-02",
              requestedDate: "2025-01-02",
              symbol: "MISSING",
            }],
          },
          VTI: point.benchmarks.VTI,
        },
      })),
      benchmarkTwrs: {
        MISSING: { status: "unavailable", reason: "missing observations" },
        VTI: { status: "available", value: "5" },
      },
      qualityIssues: [{
        code: "UNSUPPORTED_TOTAL_RETURN",
        message: "No permitted observation is available for MISSING on 2025-01-02",
        requestedDate: "2025-01-02",
        symbol: "MISSING",
      }],
    }

    render(
      <PerformanceExplorer
        benchmarkOrder={["MISSING", "VTI"]}
        onRetry={onRetry}
        series={unavailableSeries}
      />,
    )

    expect(screen.getByText(
      "MISSING için 2 Ocak 2025 tarihinde düzeltilmiş toplam getiri verisi bulunamadı.",
    )).toBeInTheDocument()
    expect(screen.getByText("Grafik serileri: Portföy, MISSING, VTI.")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Performans verisini yeniden dene" }))
    expect(onRetry).toHaveBeenCalledOnce()
  })
})
