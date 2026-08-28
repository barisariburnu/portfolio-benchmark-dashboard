import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { TransactionsPanel } from "@/components/dashboard/transactions-panel"
import { parseSourceEvents } from "@/lib/api/portfolio-contract"

const events = parseSourceEvents([
  { eventType: "TRADE", id: "t1", userId: "u1", kind: "SELL", symbol: "VTI", marketDate: "2025-02-03", priceUSD: "110", quantity: "0.4", commissionUSD: "1", sequence: 2 },
  { eventType: "TRADE", id: "t2", userId: "u1", kind: "BUY", symbol: "SPY", marketDate: "2025-02-04", priceUSD: "120", quantity: "0.2", commissionUSD: "1", sequence: 3 },
  { eventType: "DIVIDEND", id: "d1", userId: "u1", kind: "CASH", symbol: "VTI", marketDate: "2025-01-15", netUSD: "8.5", sequence: 1, reversedAt: "2025-02-01T12:00:00.000Z", reversalReason: "Çift kayıt" },
])

describe("TransactionsPanel", () => {
  it("explains immutable cancellation without exposing reversal terminology", async () => {
    const reverseEvent = vi.fn().mockResolvedValue({})
    render(<QueryClientProvider client={new QueryClient()}><TransactionsPanel events={events} reverseEvent={reverseEvent} /></QueryClientProvider>)
    expect(screen.getAllByText("İptal Edildi").length).toBeGreaterThan(0)
    await userEvent.click(screen.getAllByRole("button", { name: "VTI satışını iptal et" })[0])
    expect(screen.getByText("Bu kayıt denetim geçmişi için silinmez. İptal edildiğinde portföy hesaplarından çıkarılır; iptal nedeni ve zamanı saklanır.")).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText("İptal nedeni"), "Broker ekstresi düzeltmesi")
    await userEvent.click(screen.getByRole("button", { name: "İptali Onayla" }))
    await waitFor(() => expect(reverseEvent).toHaveBeenCalledWith("t1", "Broker ekstresi düzeltmesi"))
    expect(screen.queryByText(/tersle|terslendi|tersleme/i)).not.toBeInTheDocument()
  })

  it("describes a missing cancellation reason with cancellation wording", async () => {
    render(<QueryClientProvider client={new QueryClient()}><TransactionsPanel events={events} reverseEvent={vi.fn()} /></QueryClientProvider>)

    await userEvent.click(screen.getAllByRole("button", { name: "VTI satışını iptal et" })[0])
    await userEvent.click(screen.getByRole("button", { name: "İptali Onayla" }))

    expect(screen.getByText("İptal nedenini yazın.")).toBeInTheDocument()
  })

  it("clears a discarded reason before cancelling a different event", async () => {
    render(<QueryClientProvider client={new QueryClient()}><TransactionsPanel events={events} reverseEvent={vi.fn()} /></QueryClientProvider>)

    await userEvent.click(screen.getAllByRole("button", { name: "VTI satışını iptal et" })[0])
    await userEvent.type(screen.getByLabelText("İptal nedeni"), "Yanlış kayıt")
    await userEvent.click(screen.getByRole("button", { name: "Vazgeç" }))
    await userEvent.click(screen.getAllByRole("button", { name: "SPY alımını iptal et" })[0])

    expect(screen.getByLabelText("İptal nedeni")).toHaveValue("")
  })

  it("guards an in-flight cancellation from duplicate confirmation", async () => {
    let complete!: () => void
    const reverseEvent = vi.fn(() => new Promise<void>((resolve) => { complete = resolve }))
    render(<QueryClientProvider client={new QueryClient()}><TransactionsPanel events={events} reverseEvent={reverseEvent} /></QueryClientProvider>)
    await userEvent.click(screen.getAllByRole("button", { name: "VTI satışını iptal et" })[0])
    await userEvent.type(screen.getByLabelText("İptal nedeni"), "Broker düzeltmesi")
    const confirm = screen.getByRole("button", { name: "İptali Onayla" })

    fireEvent.click(confirm)
    fireEvent.click(confirm)

    expect(reverseEvent).toHaveBeenCalledOnce()
    expect(screen.getByRole("button", { name: "İptal ediliyor..." })).toBeDisabled()
    expect(screen.getByRole("button", { name: "İptal ediliyor..." })).toHaveAttribute("aria-busy", "true")
    expect(screen.getByLabelText("İptal nedeni")).toBeDisabled()
    expect(screen.getByRole("button", { name: "Vazgeç" })).toBeDisabled()

    complete()
    await waitFor(() => expect(screen.queryByRole("button", { name: "İptal ediliyor..." })).not.toBeInTheDocument())
  })
})
