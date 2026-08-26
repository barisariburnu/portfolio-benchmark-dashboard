import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { fxRate, money } from "@/domain/portfolio/money"

const mocks = vi.hoisted(() => ({ getUser: vi.fn(), createDividend: vi.fn(), dividends: [] as unknown[] }))
vi.mock("@/lib/auth", () => ({ getUserFromRequest: mocks.getUser }))
vi.mock("@/lib/db", () => ({ db: {} }))
vi.mock("@/services/portfolio/source-event-commands", () => ({
  createDividend: mocks.createDividend,
  IdempotencyConflictError: class IdempotencyConflictError extends Error {},
}))
vi.mock("@/services/portfolio/prisma-repositories", () => ({
  createPrismaPortfolioRepositories: () => ({
    sourceEvents: { listForUser: async () => ({
      capitalFlows: [], trades: [], dividends: mocks.dividends,
    }) },
    marketData: { listFxObservations: async () => [{
      pair: "USDTRY", marketDate: "2025-01-15", rate: fxRate("36"), source: "fixture",
      freshness: "FRESH", fetchedAt: "2025-01-15T20:00:00.000Z",
    }] },
  }),
}))

import { GET, POST } from "@/app/api/dividends/route"

describe("dividend API", () => {
  beforeEach(() => {
    mocks.getUser.mockReset().mockResolvedValue({ userId: "user-1", username: "owner" })
    mocks.createDividend.mockReset().mockResolvedValue({ created: true, dividend: { id: "d2", netUSD: "8.5" } })
    mocks.dividends = [{
      eventType: "DIVIDEND", id: "d1", userId: "user-1", kind: "CASH", symbol: "VTI",
      marketDate: "2025-01-15", netUSD: money("8.5"), grossUSD: money("10"),
      withholdingUSD: money("1.5"), sequence: 0,
    }]
  })

  it("applies period, symbol, and kind before producing reconciled totals", async () => {
    mocks.dividends.push({
      eventType: "DIVIDEND", id: "d2", userId: "user-1", kind: "DRIP", symbol: "SCHD",
      marketDate: "2025-02-15", netUSD: money("5"), reinvestmentPriceUSD: money("50"),
      reinvestedQuantity: money("0.1"), sequence: 0,
    })

    const response = await GET(new NextRequest("https://portfolio.example/api/dividends?asOf=2025-12-31&from=2025-02-01&to=2025-02-28&symbol=schd&kind=DRIP"))
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({
      lifetimeNetUSD: "5",
      bySymbol: [{ key: "SCHD", netUSD: "5" }],
      byType: [{ key: "DRIP", netUSD: "5" }],
    })
  })

  it("returns lifetime/YTD net, gross, withholding, symbol, type, and historical TRY totals", async () => {
    const response = await GET(new NextRequest("https://portfolio.example/api/dividends?asOf=2025-12-31"))
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({
      lifetimeNetUSD: "8.5", lifetimeNetTRY: "306", yearToDateNetUSD: "8.5",
      knownGrossUSD: "10", knownWithholdingUSD: "1.5",
      bySymbol: [{ key: "VTI", netUSD: "8.5", netTRY: "306" }],
      byType: [{ key: "CASH", netUSD: "8.5", netTRY: "306" }],
    })
  })

  it("accepts a commission-free reconciled DRIP", async () => {
    const response = await POST(new NextRequest("https://portfolio.example/api/dividends", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({
        kind: "DRIP", symbol: "vti", marketDate: "2025-01-15", grossUSD: "10",
        withholdingUSD: "1.5", netUSD: "8.5", reinvestmentPriceUSD: "100",
        reinvestedQuantity: "0.085", idempotencyKey: "dividend-20250115-0001",
      }),
    }))
    expect(response.status).toBe(201)
    expect(mocks.createDividend).toHaveBeenCalledWith(expect.objectContaining({
      userId: "user-1", kind: "DRIP", symbol: "VTI", netUSD: "8.5",
    }))
  })

  it("rejects a misleading unreconciled DRIP", async () => {
    const response = await POST(new NextRequest("https://portfolio.example/api/dividends", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({
        kind: "DRIP", symbol: "VTI", marketDate: "2025-01-15", netUSD: "8.5",
        reinvestmentPriceUSD: "100", reinvestedQuantity: "0.08",
        idempotencyKey: "dividend-20250115-0001",
      }),
    }))
    expect(response.status).toBe(422)
    expect(mocks.createDividend).not.toHaveBeenCalled()
  })
})
