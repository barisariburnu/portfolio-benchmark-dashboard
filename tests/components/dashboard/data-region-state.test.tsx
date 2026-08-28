import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { DataRegionState } from "@/components/dashboard/data-region-state"

describe("DataRegionState", () => {
  it.each([
    ["loading", "Veriler hazırlanıyor"],
    ["empty", "Henüz kayıt yok"],
    ["fresh", "Veriler güncel"],
    ["stale", "Bazı veriler eski"],
    ["partial", "Bazı değerler kullanılamıyor"],
    ["error", "Veriler yüklenemedi"],
    ["mutation-success", "Kayıt güncellendi"],
  ] as const)("renders a textual %s state", (state, label) => {
    render(<DataRegionState state={state} />)
    expect(screen.getByText(label)).toBeInTheDocument()
  })

  it("never substitutes a numeric zero for unavailable data", () => {
    render(<DataRegionState state="partial" description="VTI kapanış verisi bulunamadı." />)
    expect(screen.queryByText(/^0(?:[,.]0+)?$/)).not.toBeInTheDocument()
    expect(screen.getByText("VTI kapanış verisi bulunamadı.")).toBeInTheDocument()
  })

  it("keeps retry guidance when an error has a specific description", () => {
    render(<DataRegionState state="error" description="BALI verisi bulunamadı." />)

    expect(screen.getByText("BALI verisi bulunamadı.")).toBeInTheDocument()
    expect(screen.getByText("Veri kaynağını kontrol edip yeniden deneyin.")).toBeInTheDocument()
  })

  it.each(["error", "partial"] as const)("invokes the named retry action for a %s state", async (state) => {
    const onRetry = vi.fn()
    render(<DataRegionState state={state} onRetry={onRetry} />)

    await userEvent.click(screen.getByRole("button", { name: "Yeniden Dene" }))

    expect(onRetry).toHaveBeenCalledOnce()
  })

  it.each(["loading", "empty", "fresh", "stale", "mutation-success"] as const)("does not expose retry for a %s state", (state) => {
    render(<DataRegionState state={state} onRetry={vi.fn()} />)

    expect(screen.queryByRole("button", { name: "Yeniden Dene" })).not.toBeInTheDocument()
  })

  it("disables retry and announces an in-flight refetch", async () => {
    const onRetry = vi.fn()
    render(<DataRegionState state="error" onRetry={onRetry} retrying />)

    const retry = screen.getByRole("button", { name: "Yeniden deneniyor..." })
    expect(retry).toBeDisabled()
    expect(retry).toHaveAttribute("aria-busy", "true")
    await userEvent.click(retry)
    expect(onRetry).not.toHaveBeenCalled()
  })
})
