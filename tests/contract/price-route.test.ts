import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  historicalPrices: vi.fn(),
  currentPrice: vi.fn(),
}))

vi.mock("@/lib/auth", () => ({ getUserFromRequest: mocks.getUser }))
vi.mock("@/lib/yahoo-finance", () => ({
  getHistoricalPrices: mocks.historicalPrices,
  getCurrentPrice: mocks.currentPrice,
}))

import { GET as getPrices } from "@/app/api/prices/route"

describe("strict price lookup route", () => {
  beforeEach(() => {
    mocks.getUser.mockReset().mockResolvedValue({ userId: "user-1", username: "owner" })
    mocks.historicalPrices.mockReset()
    mocks.currentPrice.mockReset()
  })

  it("does not label a current quote as the requested historical price", async () => {
    mocks.historicalPrices.mockRejectedValue(new Error("provider unavailable"))
    mocks.currentPrice.mockResolvedValue(123.45)
    const response = await getPrices(new NextRequest(
      "https://portfolio.example/api/prices?symbol=BALI&date=2025-01-02",
    ))
    expect(response.status).toBe(404)
    expect(await response.json()).not.toHaveProperty("price")
    expect(mocks.currentPrice).not.toHaveBeenCalled()
  })

  it("returns explicit nulls rather than fabricated current prices", async () => {
    mocks.currentPrice.mockResolvedValue(null)
    const response = await getPrices(new NextRequest(
      "https://portfolio.example/api/prices?symbols=BALI,SPYI",
    ))
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ BALI: null, SPYI: null })
  })

  it("rejects invalid calendar dates before lookup", async () => {
    const response = await getPrices(new NextRequest(
      "https://portfolio.example/api/prices?symbol=BALI&date=2025-02-30",
    ))
    expect(response.status).toBe(422)
    expect(mocks.historicalPrices).not.toHaveBeenCalled()
    expect(mocks.currentPrice).not.toHaveBeenCalled()
  })
})
