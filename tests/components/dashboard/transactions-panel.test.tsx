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
  it("shows reversal history and requires an attributed reason before reversing", async () => {
    const reverseEvent = vi.fn().mockResolvedValue({})
    render(<QueryClientProvider client={new QueryClient()}><TransactionsPanel events={events} reverseEvent={reverseEvent} /></QueryClientProvider>)
    expect(screen.getAllByText("Terslendi").length).toBeGreaterThan(0)
    await userEvent.click(screen.getAllByRole("button", { name: "VTI satışını tersle" })[0])
    await userEvent.type(screen.getByLabelText("Tersleme nedeni"), "Broker ekstresi düzeltmesi")
    await userEvent.click(screen.getByRole("button", { name: "Terslemeyi Onayla" }))
    await waitFor(() => expect(reverseEvent).toHaveBeenCalledWith("t1", "Broker ekstresi düzeltmesi"))
  })
})
