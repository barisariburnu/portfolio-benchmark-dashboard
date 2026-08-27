import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  historicalPrices: vi.fn(),
  currentPrice: vi.fn(),
  exchangeRate: vi.fn(),
}))

vi.mock("@/lib/auth", () => ({ getUserFromRequest: mocks.getUser }))
vi.mock("@/lib/yahoo-finance", () => ({
  getHistoricalPrices: mocks.historicalPrices,
  getCurrentPrice: mocks.currentPrice,
  getExchangeRate: mocks.exchangeRate,
  setForceRefresh: vi.fn(),
}))

import { GET as getExchangeRate } from "@/app/api/exchange-rate/route"
import { GET as getPrices } from "@/app/api/prices/route"

describe("strict price and FX lookup routes", () => {
  beforeEach(() => {
    mocks.getUser.mockReset()
    mocks.historicalPrices.mockReset()
    mocks.currentPrice.mockReset()
    mocks.exchangeRate.mockReset()
    mocks.getUser.mockResolvedValue({ userId: "user-1", username: "owner" })
  })

  it("does not label a current quote as the requested historical price", async () => {
    mocks.historicalPrices.mockRejectedValue(new Error("provider unavailable"))
    mocks.currentPrice.mockResolvedValue(123.45)

    const response = await getPrices(new NextRequest(
      "https://portfolio.example/api/prices?symbol=BALI&date=2025-01-02",
    ))
    const body = await response.json()

    expect(response.status).toBe(404)
    expect(body).not.toHaveProperty("price")
    expect(mocks.currentPrice).not.toHaveBeenCalled()
  })

  it("rejects an invented approximate FX value without returning its number", async () => {
    mocks.exchangeRate.mockResolvedValue({
      rate: 36,
      date: "2025-01-02",
      isApproximate: true,
      source: "hard-coded-fallback",
    })

    const response = await getExchangeRate(new NextRequest(
      "https://portfolio.example/api/exchange-rate?date=2025-01-02",
    ))
    const body = await response.json()

    expect(response.status).toBe(502)
    expect(body).not.toHaveProperty("rate")
  })

  it("returns explicit nulls rather than fabricated current prices on provider failure", async () => {
    mocks.currentPrice.mockResolvedValue(null)

    const response = await getPrices(new NextRequest(
      "https://portfolio.example/api/prices?symbols=BALI,SPYI",
    ))

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ BALI: null, SPYI: null })
  })

  it("rejects invalid calendar dates before any lookup", async () => {
    const priceResponse = await getPrices(new NextRequest(
      "https://portfolio.example/api/prices?symbol=BALI&date=2025-02-30",
    ))
    const fxResponse = await getExchangeRate(new NextRequest(
      "https://portfolio.example/api/exchange-rate?date=2025-02-30",
    ))

    expect(priceResponse.status).toBe(422)
    expect(fxResponse.status).toBe(422)
    expect(mocks.historicalPrices).not.toHaveBeenCalled()
    expect(mocks.currentPrice).not.toHaveBeenCalled()
    expect(mocks.exchangeRate).not.toHaveBeenCalled()
  })
})
