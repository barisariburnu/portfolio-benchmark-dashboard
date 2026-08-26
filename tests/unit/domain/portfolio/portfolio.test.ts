import { describe, expect, it } from "vitest"

import { fxRate, money, price, quantity } from "@/domain/portfolio/money"
import { calculateRealPortfolio } from "@/domain/portfolio/portfolio"
import type { CapitalFlow, DividendEvent, FxObservation, MarketObservation, Trade } from "@/domain/portfolio/types"
import { goldenPortfolio } from "../../../fixtures/golden-portfolio"

function typedGoldenInput() {
  const capitalFlows: CapitalFlow[] = []
  const trades: Trade[] = []
  const dividends: DividendEvent[] = []

  for (const event of goldenPortfolio.events) {
    if (event.type === "CAPITAL_FLOW") {
      capitalFlows.push({
        eventType: "CAPITAL_FLOW",
        id: event.id,
        userId: goldenPortfolio.userId,
        kind: event.kind,
        marketDate: event.marketDate,
        amountUSD: money(event.amountUSD),
        sequence: event.sequence,
        ...("linkedTradeId" in event ? { linkedTradeId: event.linkedTradeId } : {}),
      })
    } else if (event.type === "TRADE") {
      trades.push({
        eventType: "TRADE",
        id: event.id,
        userId: goldenPortfolio.userId,
        kind: event.kind,
        symbol: event.symbol,
        marketDate: event.marketDate,
        priceUSD: price(event.priceUSD),
        quantity: quantity(event.quantity),
        commissionUSD: money(event.commissionUSD),
        sequence: event.sequence,
        ...("capitalFlowId" in event ? { capitalFlowId: event.capitalFlowId } : {}),
      })
    } else {
      dividends.push({
        eventType: "DIVIDEND",
        id: event.id,
        userId: goldenPortfolio.userId,
        kind: event.kind,
        symbol: event.symbol,
        marketDate: event.marketDate,
        netUSD: money(event.netUSD),
        sequence: event.sequence,
        ...("grossUSD" in event ? { grossUSD: money(event.grossUSD) } : {}),
        ...("withholdingUSD" in event ? { withholdingUSD: money(event.withholdingUSD) } : {}),
        ...("reinvestmentPriceUSD" in event ? { reinvestmentPriceUSD: price(event.reinvestmentPriceUSD) } : {}),
        ...("reinvestedQuantity" in event ? { reinvestedQuantity: quantity(event.reinvestedQuantity) } : {}),
      })
    }
  }

  const marketObservations: MarketObservation[] = goldenPortfolio.marketObservations.map((observation) => ({
    symbol: observation.symbol,
    marketDate: observation.marketDate,
    closeUSD: price(observation.closeUSD),
    adjustedCloseUSD: price(observation.adjustedCloseUSD),
    source: observation.source,
    fetchedAt: observation.fetchedAt,
    freshness: observation.freshness,
  }))
  const fxObservations: FxObservation[] = goldenPortfolio.fxObservations.map((observation) => ({
    pair: observation.pair,
    marketDate: observation.marketDate,
    rate: fxRate(observation.rate),
    source: observation.source,
    fetchedAt: observation.fetchedAt,
    freshness: observation.freshness,
  }))

  return { capitalFlows, trades, dividends, marketObservations, fxObservations }
}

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

  it("marks TRY attribution unavailable when a required historical FX observation is missing", () => {
    const input = typedGoldenInput()
    const result = calculateRealPortfolio({
      ...input,
      fxObservations: input.fxObservations.filter((observation) => observation.marketDate !== "2025-01-06"),
      asOf: goldenPortfolio.asOf,
    })

    expect(result.netContributedTRY).toBeUndefined()
    expect(result.qualityIssues.some((issue) => issue.code === "MISSING_FX" && issue.requestedDate === "2025-01-04")).toBe(true)
  })
})
