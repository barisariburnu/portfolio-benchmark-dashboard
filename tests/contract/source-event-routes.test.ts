import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  createFlow: vi.fn(),
  createInvestment: vi.fn(),
}))

vi.mock("@/lib/auth", () => ({ getUserFromRequest: mocks.getUser }))
vi.mock("@/lib/db", () => ({ db: {} }))
vi.mock("@/services/portfolio/source-event-commands", () => ({
  createCapitalFlow: mocks.createFlow,
  createLinkedInvestment: mocks.createInvestment,
  IdempotencyConflictError: class IdempotencyConflictError extends Error {},
  InsufficientCashError: class InsufficientCashError extends Error {},
}))

import { POST as postCapitalFlow } from "@/app/api/capital-flows/route"
import { POST as postInvestment } from "@/app/api/transactions/route"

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
})
