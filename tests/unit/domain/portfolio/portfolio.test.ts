import { describe, expect, it } from "vitest"

import { fxRate, money, price, quantity } from "@/domain/portfolio/money"
import { calculateRealPortfolio } from "@/domain/portfolio/portfolio"
import { UnavailableObservationError } from "@/domain/portfolio/observation-error"
import { goldenPortfolio } from "../../../fixtures/golden-portfolio"
import { typedGoldenInput } from "../../../helpers/typed-golden-portfolio"

describe("real portfolio valuation", () => {
  it("matches golden USD cash, holdings, commission, contribution, and return", () => {
    const result = calculateRealPortfolio({
      asOf: goldenPortfolio.asOf,
      ...typedGoldenInput(),
    })

    expect(result.depositsUSD.toFixed(2)).toBe(goldenPortfolio.expected.depositsUSD)
    expect(result.withdrawalsUSD.toFixed(2)).toBe(goldenPortfolio.expected.withdrawalsUSD)
    expect(result.netContributedUSD.toFixed(2)).toBe(goldenPortfolio.expected.netContributedUSD)
    expect(result.commissionUSD.toFixed(2)).toBe(goldenPortfolio.expected.commissionsUSD)
    expect(result.cashUSD.toFixed(2)).toBe(goldenPortfolio.expected.cashUSD)
    expect(result.valueUSD.toFixed(2)).toBe(goldenPortfolio.expected.valueUSD)
    expect(result.gainUSD.toFixed(2)).toBe(goldenPortfolio.expected.gainUSD)
    expect(result.simpleReturnUSD.toFixed(2)).toBe(goldenPortfolio.expected.simpleReturnPercent)
    expect(result.positions.map((position) => ({
      symbol: position.symbol,
      quantity: position.quantity.toFixed(6),
      valueUSD: position.valueUSD.toFixed(2),
    }))).toEqual(goldenPortfolio.expected.positions)
    expect(result.positions.map((position) => position.valueTRY?.toFixed(2))).toEqual(["51660.00", "27846.00"])
    expect(result.positions.map((position) => ({
      symbol: position.symbol,
      averageCostUSD: position.averageCostUSD.toFixed(8),
      costBasisUSD: position.costBasisUSD.toFixed(2),
      gainUSD: position.gainUSD.toFixed(2),
      simpleReturn: position.simpleReturn.toFixed(2),
      allocation: position.allocation.toFixed(2),
    }))).toEqual([
      { symbol: "AAPL", averageCostUSD: "100.00000000", costBasisUSD: "820.00", gainUSD: "410.00", simpleReturn: "50.00", allocation: "64.98" },
      { symbol: "MSFT", averageCostUSD: "100.19607843", costBasisUSD: "511.00", gainUSD: "152.00", simpleReturn: "29.75", allocation: "35.02" },
    ])
  })

  it("uses dated flow FX and current valuation FX without requiring TRY input", () => {
    const result = calculateRealPortfolio({
      asOf: goldenPortfolio.asOf,
      ...typedGoldenInput(),
    })

    expect(result.netContributedTRY?.toFixed(2)).toBe(goldenPortfolio.expected.netContributedTRY)
    expect(result.valueTRY?.toFixed(2)).toBe(goldenPortfolio.expected.valueTRY)
    expect(result.gainTRY?.toFixed(2)).toBe(goldenPortfolio.expected.gainTRY)
    expect(result.simpleReturnTRY?.toFixed(2)).toBe(goldenPortfolio.expected.simpleReturnTRYPercent)
  })

  it("does not treat DRIP or cash dividends as external contributed capital", () => {
    const input = typedGoldenInput()
    const withoutDividends = calculateRealPortfolio({ ...input, dividends: [], asOf: goldenPortfolio.asOf })
    const withDividends = calculateRealPortfolio({ ...input, asOf: goldenPortfolio.asOf })

    expect(withDividends.netContributedUSD.toString()).toBe(withoutDividends.netContributedUSD.toString())
    expect(withDividends.cashUSD.minus(withoutDividends.cashUSD).toString()).toBe("20")
    expect(withDividends.valueUSD.minus(withoutDividends.valueUSD).toString()).toBe("63")
  })

  it("throws a typed USDTRY issue when a required historical FX observation is missing", () => {
    const input = typedGoldenInput()
    try {
      calculateRealPortfolio({
        ...input,
        fxObservations: input.fxObservations.filter((observation) => observation.marketDate !== "2025-01-06"),
        asOf: goldenPortfolio.asOf,
      })
      throw new Error("Expected unavailable FX observation")
    } catch (error) {
      expect(error).toBeInstanceOf(UnavailableObservationError)
      expect((error as UnavailableObservationError).issues).toContainEqual(expect.objectContaining({
        code: "MISSING_FX",
        requestedDate: "2025-01-04",
        pair: "USDTRY",
      }))
    }
  })

  it("throws a typed symbol issue when an open holding has no permitted price", () => {
    const input = typedGoldenInput()
    try {
      calculateRealPortfolio({
        ...input,
        marketObservations: input.marketObservations.filter((observation) => observation.symbol !== "AAPL"),
        asOf: goldenPortfolio.asOf,
      })
      throw new Error("Expected unavailable market observation")
    } catch (error) {
      expect(error).toBeInstanceOf(UnavailableObservationError)
      expect((error as UnavailableObservationError).issues).toContainEqual(expect.objectContaining({
        code: "MISSING_PRICE",
        requestedDate: goldenPortfolio.asOf,
        symbol: "AAPL",
      }))
    }
  })

  it("normalizes cash drift below the stored USD precision after a fully funded purchase", () => {
    const result = calculateRealPortfolio({
      asOf: "2026-01-02",
      capitalFlows: [{
        eventType: "CAPITAL_FLOW",
        id: "deposit",
        userId: "user",
        kind: "DEPOSIT",
        marketDate: "2026-01-02",
        amountUSD: money("416.210166"),
        sequence: 0,
      }],
      trades: [{
        eventType: "TRADE",
        id: "buy",
        userId: "user",
        kind: "BUY",
        symbol: "ETF",
        marketDate: "2026-01-02",
        priceUSD: price("416.21016609"),
        quantity: quantity("1"),
        commissionUSD: money("0"),
        sequence: 1,
      }],
      dividends: [],
      marketObservations: [{
        symbol: "ETF",
        marketDate: "2026-01-02",
        closeUSD: price("416.21016609"),
        source: "fixture",
        fetchedAt: "2026-01-02T00:00:00Z",
        freshness: "FRESH",
      }],
      fxObservations: [{
        pair: "USDTRY",
        marketDate: "2026-01-02",
        rate: fxRate("43"),
        source: "fixture",
        fetchedAt: "2026-01-02T00:00:00Z",
        freshness: "FRESH",
      }],
    })

    expect(result.cashUSD.toFixed(6)).toBe("0.000000")
  })
})
