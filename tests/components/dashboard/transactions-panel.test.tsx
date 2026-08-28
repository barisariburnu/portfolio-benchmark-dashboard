import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { TransactionsPanel } from "@/components/dashboard/transactions-panel"
import { parseSourceEvents } from "@/lib/api/portfolio-contract"

const events = parseSourceEvents([
  { eventType: "TRADE", id: "t1", userId: "u1", kind: "SELL", symbol: "VTI", marketDate: "2025-02-03", priceUSD: "110", quantity: "0.4", commissionUSD: "1", sequence: 2 },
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
})
