import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { DividendForm } from "@/components/events/dividend-form"
import { InvestmentForm } from "@/components/events/investment-form"
import { SaleForm } from "@/components/events/sale-form"
import { WithdrawalForm } from "@/components/events/withdrawal-form"

describe("source event forms", () => {
  it("maps a linked USD contribution and BUY while preserving the draft after server failure", async () => {
    const submitEvent = vi.fn().mockRejectedValue(new Error("Sunucu reddetti"))
    render(<InvestmentForm onSuccess={vi.fn()} submitEvent={submitEvent} />)

    fireEvent.change(screen.getByLabelText("İşlem tarihi"), { target: { value: "2025-01-02" } })
    await userEvent.type(screen.getByLabelText("USD katkı"), "101")
    await userEvent.type(screen.getByLabelText("Sembol"), "vti")
    await userEvent.type(screen.getByLabelText("Fiyat (USD/adet)"), "100")
    await userEvent.type(screen.getByLabelText("Adet"), "1")
    await userEvent.clear(screen.getByLabelText("Komisyon (USD)"))
    await userEvent.type(screen.getByLabelText("Komisyon (USD)"), "1")
    await userEvent.click(screen.getByRole("button", { name: "Katkı ve Alımı Kaydet" }))

    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Sunucu reddetti"))
    expect(submitEvent).toHaveBeenCalledWith("/api/transactions", expect.objectContaining({
      marketDate: "2025-01-02", contributionUSD: "101", symbol: "VTI",
      priceUSD: "100", quantity: "1", commissionUSD: "1",
    }))
    expect(submitEvent.mock.calls[0][1]).not.toHaveProperty("try")
    expect(screen.getByLabelText("USD katkı")).toHaveValue(101)
    expect(screen.getByLabelText("Sembol")).toHaveValue("vti")
  })

  it("maps DRIP gross, withholding, net, price, and quantity without commission", async () => {
    const submitEvent = vi.fn().mockResolvedValue({})
    render(<DividendForm onSuccess={vi.fn()} submitEvent={submitEvent} symbols={["VTI"]} />)
    fireEvent.change(screen.getByLabelText("Temettü tarihi"), { target: { value: "2025-01-15" } })
    await userEvent.type(screen.getByLabelText("Brüt temettü (USD)"), "10")
    await userEvent.type(screen.getByLabelText("Stopaj (USD)"), "1.5")
    await userEvent.type(screen.getByLabelText("Net temettü (USD)"), "8.5")
    await userEvent.type(screen.getByLabelText("Yeniden yatırım fiyatı (USD/adet)"), "100")
    await userEvent.type(screen.getByLabelText("Yeniden yatırılan adet"), "0.085")
    await userEvent.click(screen.getByRole("button", { name: "Temettüyü Kaydet" }))

    await waitFor(() => expect(submitEvent).toHaveBeenCalledWith("/api/dividends", expect.objectContaining({
      kind: "DRIP", symbol: "VTI", grossUSD: "10", withholdingUSD: "1.5", netUSD: "8.5",
      reinvestmentPriceUSD: "100", reinvestedQuantity: "0.085",
    })))
    expect(submitEvent.mock.calls[0][1]).not.toHaveProperty("commissionUSD")
  })

  it("accepts a dividend symbol even when there is no current open position", async () => {
    const submitEvent = vi.fn().mockResolvedValue({})
    render(<DividendForm onSuccess={vi.fn()} submitEvent={submitEvent} symbols={[]} />)
    await userEvent.type(screen.getByLabelText("Sembol"), "schd")
    fireEvent.change(screen.getByLabelText("Temettü türü"), { target: { value: "CASH" } })
    await userEvent.type(screen.getByLabelText("Net temettü (USD)"), "5")
    await userEvent.click(screen.getByRole("button", { name: "Temettüyü Kaydet" }))
    await waitFor(() => expect(submitEvent).toHaveBeenCalledWith("/api/dividends", expect.objectContaining({ symbol: "SCHD", kind: "CASH" })))
  })

  it("blocks a sale above the server-provided available quantity", async () => {
    const submitEvent = vi.fn()
    render(<SaleForm onSuccess={vi.fn()} positions={[{ symbol: "VTI", quantity: "1" }]} submitEvent={submitEvent} />)
    await userEvent.type(screen.getByLabelText("Satılacak adet"), "2")
    await userEvent.type(screen.getByLabelText("Satış fiyatı (USD/adet)"), "110")
    await userEvent.click(screen.getByRole("button", { name: "Satışı Kaydet" }))
    expect(screen.getByRole("alert")).toHaveTextContent("Kullanılabilir adet: 1")
    expect(submitEvent).not.toHaveBeenCalled()
  })

  it("blocks a withdrawal above server-provided available cash", async () => {
    const submitEvent = vi.fn()
    render(<WithdrawalForm availableCashUSD="50" onSuccess={vi.fn()} submitEvent={submitEvent} />)
    await userEvent.type(screen.getByLabelText("Çekilecek tutar (USD)"), "51")
    await userEvent.click(screen.getByRole("button", { name: "Çekimi Kaydet" }))
    expect(screen.getByRole("alert")).toHaveTextContent("Kullanılabilir nakit: $50.00")
    expect(submitEvent).not.toHaveBeenCalled()
  })
})
