import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { MetricCard } from "@/components/dashboard/metric-card"

describe("MetricCard", () => {
  it("shows value, status, as-of context, and detail action", async () => {
    const detail = vi.fn()
    render(<MetricCard title="Toplam Temettü" value="$42.50" secondary="YBB $12.50" state="fresh" asOf="31 Aralık 2025" detailLabel="Detayları aç" onDetail={detail} />)
    expect(screen.getByRole("heading", { name: "Toplam Temettü" })).toBeInTheDocument()
    expect(screen.getByText("$42.50")).toBeInTheDocument()
    expect(screen.getAllByText(/31 Aralık 2025/)).toHaveLength(2)
    await userEvent.click(screen.getByRole("button", { name: "Detayları aç" }))
    expect(detail).toHaveBeenCalledOnce()
  })

  it("renders unavailable as text and never as zero", () => {
    render(<MetricCard title="Saf alternatif" state="unavailable" asOf="31 Aralık 2025" />)
    expect(screen.getByText("Kullanılamıyor")).toBeInTheDocument()
    expect(screen.queryByText(/^0(?:[,.]0+)?$/)).not.toBeInTheDocument()
  })
})
