import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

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
})
