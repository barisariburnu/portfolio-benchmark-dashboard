import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  createFlow: vi.fn(),
  createInvestment: vi.fn(),
  createSale: vi.fn(),
  reverseEvent: vi.fn(),
}))

vi.mock("@/lib/auth", () => ({ getUserFromRequest: mocks.getUser }))
vi.mock("@/lib/db", () => ({ db: {} }))
vi.mock("@/services/portfolio/source-event-commands", () => ({
  createCapitalFlow: mocks.createFlow,
  createLinkedInvestment: mocks.createInvestment,
  createSale: mocks.createSale,
  reverseSourceEvent: mocks.reverseEvent,
  IdempotencyConflictError: class IdempotencyConflictError extends Error {},
  InsufficientCashError: class InsufficientCashError extends Error {},
  InsufficientQuantityError: class InsufficientQuantityError extends Error {},
  ReversalConflictError: class ReversalConflictError extends Error {},
  SourceEventNotFoundError: class SourceEventNotFoundError extends Error {},
}))

import { POST as postCapitalFlow } from "@/app/api/capital-flows/route"
import { POST as postInvestment } from "@/app/api/transactions/route"
import { POST as postSale } from "@/app/api/transactions/sales/route"
import { DELETE as reverseEvent } from "@/app/api/transactions/[id]/route"

function request(path: string, body: unknown) {
  return new NextRequest(`https://portfolio.example${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  })
}

describe("exact source-event write contracts", () => {
  beforeEach(() => {
    mocks.getUser.mockReset().mockResolvedValue({ userId: "user-1", username: "owner" })
    mocks.createFlow.mockReset().mockResolvedValue({ created: true, capitalFlow: { id: "flow-1", amountUSD: "100" } })
    mocks.createInvestment.mockReset().mockResolvedValue({
      created: true,
      capitalFlow: { id: "flow-1", amountUSD: "101" },
      trade: { id: "trade-1", priceUSD: "100", quantity: "1", commissionUSD: "1" },
    })
    mocks.createSale.mockReset().mockResolvedValue({ created: true, trade: { id: "trade-2" } })
    mocks.reverseEvent.mockReset().mockResolvedValue({ reversedIds: ["trade-1", "flow-1"] })
  })

  it("accepts a USD-only capital flow with strict string decimals", async () => {
    const response = await postCapitalFlow(request("/api/capital-flows", {
      kind: "DEPOSIT", marketDate: "2025-01-02", amountUSD: "100.123456",
      idempotencyKey: "deposit-20250102-0001", notes: "USD funding",
    }))
    expect(response.status).toBe(201)
    expect(mocks.createFlow).toHaveBeenCalledWith(expect.objectContaining({
      userId: "user-1", amountUSD: "100.123456", marketDate: "2025-01-02",
    }))
  })

  it.each([
    { body: { kind: "DEPOSIT", marketDate: "2025-01-02", amountUSD: 100, idempotencyKey: "deposit-20250102-0001" }, label: "numeric money" },
    { body: { kind: "DEPOSIT", marketDate: "2025-02-30", amountUSD: "100", idempotencyKey: "deposit-20250102-0001" }, label: "invalid date" },
    { body: { kind: "DEPOSIT", marketDate: "2025-01-02", amountUSD: "100", idempotencyKey: "deposit-20250102-0001", extra: true }, label: "unknown key" },
  ])("rejects invalid capital flow: $label", async ({ body }) => {
    const response = await postCapitalFlow(request("/api/capital-flows", body))
    expect(response.status).toBe(422)
    expect(mocks.createFlow).not.toHaveBeenCalled()
  })

  it("creates a linked deposit and BUY with exact values", async () => {
    const response = await postInvestment(request("/api/transactions", {
      marketDate: "2025-01-02", contributionUSD: "101.000000", symbol: "vti",
      priceUSD: "100.00000000", quantity: "1.000000000000", commissionUSD: "1.000000",
      idempotencyKey: "investment-20250102-0001",
    }))
    expect(response.status).toBe(201)
    expect(mocks.createInvestment).toHaveBeenCalledWith(expect.objectContaining({
      userId: "user-1", symbol: "VTI", contributionUSD: "101.000000",
    }))
  })

  it("rejects a linked investment whose contribution does not reconcile", async () => {
    const response = await postInvestment(request("/api/transactions", {
      marketDate: "2025-01-02", contributionUSD: "99", symbol: "VTI",
      priceUSD: "100", quantity: "1", commissionUSD: "1",
      idempotencyKey: "investment-20250102-0001",
    }))
    expect(response.status).toBe(422)
    expect(mocks.createInvestment).not.toHaveBeenCalled()
  })

  it("requires authentication for both write boundaries", async () => {
    mocks.getUser.mockResolvedValue(null)
    const response = await postCapitalFlow(request("/api/capital-flows", {
      kind: "DEPOSIT", marketDate: "2025-01-02", amountUSD: "100",
      idempotencyKey: "deposit-20250102-0001",
    }))
    expect(response.status).toBe(401)
  })

  it("accepts an exact idempotent SELL request", async () => {
    const response = await postSale(request("/api/transactions/sales", {
      marketDate: "2025-02-03", symbol: "vti", priceUSD: "110", quantity: "0.4",
      commissionUSD: "1", idempotencyKey: "sale-20250203-0001",
    }))
    expect(response.status).toBe(201)
    expect(mocks.createSale).toHaveBeenCalledWith(expect.objectContaining({
      userId: "user-1", symbol: "VTI", quantity: "0.4",
    }))
  })

  it("turns DELETE into an attributed reversal instead of physical deletion", async () => {
    const response = await reverseEvent(new NextRequest("https://portfolio.example/api/transactions/trade-1", {
      method: "DELETE", headers: { "content-type": "application/json" },
      body: JSON.stringify({ reason: "Broker ekstresi düzeltmesi" }),
    }), { params: Promise.resolve({ id: "trade-1" }) })
    expect(response.status).toBe(200)
    expect(mocks.reverseEvent).toHaveBeenCalledWith(expect.objectContaining({
      userId: "user-1", eventId: "trade-1", reason: "Broker ekstresi düzeltmesi",
    }))
  })

  it("uses cancellation wording when DELETE has no attributable reason", async () => {
    const response = await reverseEvent(new NextRequest("https://portfolio.example/api/transactions/trade-1", {
      method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ reason: "" }),
    }), { params: Promise.resolve({ id: "trade-1" }) })

    expect(response.status).toBe(422)
    await expect(response.json()).resolves.toMatchObject({ error: "İptal nedeni gereklidir." })
    expect(mocks.reverseEvent).not.toHaveBeenCalled()
  })
})
