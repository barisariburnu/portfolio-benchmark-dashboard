import Decimal from "decimal.js"
import { describe, expect, it } from "vitest"

import { summarizeDividends } from "@/domain/portfolio/dividends"
import { fxRate, money, price, quantity } from "@/domain/portfolio/money"
import { calculateRealPortfolio } from "@/domain/portfolio/portfolio"
import type { CapitalFlow, DividendEvent, FxObservation, MarketObservation, Trade } from "@/domain/portfolio/types"
import { goldenPortfolio } from "../../../fixtures/golden-portfolio"

function typedDividends(): DividendEvent[] {
  return goldenPortfolio.events
    .filter((event) => event.type === "DIVIDEND")
    .map((event) => ({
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
    }))
}

function typedFx(): FxObservation[] {
  return goldenPortfolio.fxObservations.map((observation) => ({
    pair: observation.pair,
    marketDate: observation.marketDate,
    rate: fxRate(observation.rate),
    source: observation.source,
    fetchedAt: observation.fetchedAt,
    freshness: observation.freshness,
  }))
}

describe("dividend income summary", () => {
  it("reconciles lifetime, YTD, known gross/withholding, USD, and historical TRY", () => {
    const result = summarizeDividends({
      asOf: goldenPortfolio.asOf,
      dividends: typedDividends(),
      fxObservations: typedFx(),
    })

    expect(result.lifetimeNetUSD.toFixed(2)).toBe(goldenPortfolio.expected.dividends.lifetimeNetUSD)
    expect(result.yearToDateNetUSD.toFixed(2)).toBe(goldenPortfolio.expected.dividends.yearToDateNetUSD)
    expect(result.knownGrossUSD.toFixed(2)).toBe(goldenPortfolio.expected.dividends.knownGrossUSD)
    expect(result.knownWithholdingUSD.toFixed(2)).toBe(goldenPortfolio.expected.dividends.knownWithholdingUSD)
    expect(result.lifetimeNetTRY?.toFixed(2)).toBe(goldenPortfolio.expected.dividends.lifetimeNetTRY)
    expect(Object.fromEntries(result.byMonth.map((item) => [item.key, item.netUSD.toFixed(2)]))).toEqual({
      "2024-03": "20.00", "2024-06": "8.00", "2025-02": "11.00", "2025-05": "12.00",
    })
    expect(result.events.map((event) => ({ id: event.id, netUSD: event.netUSD.toFixed(2), netTRY: event.netTRY?.toFixed(2) }))).toEqual([
      { id: "dividend-001", netUSD: "20.00", netTRY: "640.00" },
      { id: "dividend-002", netUSD: "8.00", netTRY: "260.00" },
      { id: "dividend-003", netUSD: "11.00", netTRY: "396.00" },
      { id: "dividend-004", netUSD: "12.00", netTRY: "456.00" },
    ])
  })

  it("reconciles symbol and DRIP-versus-cash breakdowns to the lifetime headline", () => {
    const result = summarizeDividends({ asOf: goldenPortfolio.asOf, dividends: typedDividends(), fxObservations: typedFx() })

    expect(Object.fromEntries(result.bySymbol.map((item) => [item.key, item.netUSD.toFixed(2)]))).toEqual(goldenPortfolio.expected.dividends.bySymbolUSD)
    expect(Object.fromEntries(result.byType.map((item) => [item.key, item.netUSD.toFixed(2)]))).toEqual(goldenPortfolio.expected.dividends.byTypeUSD)
    expect(result.bySymbol.reduce((sum, item) => sum.plus(item.netUSD), new Decimal(0)).toFixed(2)).toBe(result.lifetimeNetUSD.toFixed(2))
    expect(result.byType.reduce((sum, item) => sum.plus(item.netUSD), new Decimal(0)).toFixed(2)).toBe(result.lifetimeNetUSD.toFixed(2))
  })

  it("treats a legacy event without gross or withholding as net received", () => {
    const result = summarizeDividends({
      asOf: goldenPortfolio.asOf,
      dividends: typedDividends().filter((event) => event.id === "dividend-003"),
      fxObservations: typedFx(),
    })

    expect(result.lifetimeNetUSD.toString()).toBe("11")
    expect(result.knownGrossUSD.toString()).toBe("0")
    expect(result.knownWithholdingUSD.toString()).toBe("0")
  })

  it("uses the as-of calendar year for YTD", () => {
    const result = summarizeDividends({
      asOf: "2024-12-31",
      dividends: typedDividends(),
      fxObservations: typedFx(),
    })

    expect(result.lifetimeNetUSD.toString()).toBe("28")
    expect(result.yearToDateNetUSD.toString()).toBe("28")
  })

  it("rejects inconsistent gross-minus-withholding and DRIP reinvestment values", () => {
    const [drip] = typedDividends()

    expect(() => summarizeDividends({
      asOf: goldenPortfolio.asOf,
      dividends: [{ ...drip, grossUSD: money("25"), withholdingUSD: money("4"), netUSD: money("20") }],
      fxObservations: typedFx(),
    })).toThrow(/gross.*withholding.*net/i)

    expect(() => summarizeDividends({
      asOf: goldenPortfolio.asOf,
      dividends: [{ ...drip, reinvestedQuantity: quantity("0.3") }],
      fxObservations: typedFx(),
    })).toThrow(/reinvest/i)
  })

  it("keeps USD totals but marks TRY unavailable when event-date FX is missing", () => {
    const result = summarizeDividends({
      asOf: goldenPortfolio.asOf,
      dividends: typedDividends(),
      fxObservations: typedFx().filter((observation) => observation.marketDate !== "2024-06-17"),
    })

    expect(result.lifetimeNetUSD.toFixed(2)).toBe(goldenPortfolio.expected.dividends.lifetimeNetUSD)
    expect(result.lifetimeNetTRY).toBeUndefined()
    expect(result.qualityIssues.some((issue) => issue.code === "MISSING_FX" && issue.requestedDate === "2024-06-15")).toBe(true)
  })

  it("reports DRIP income without adding it a second time to portfolio gain", () => {
    const capitalFlow: CapitalFlow = { eventType: "CAPITAL_FLOW", id: "flow", userId: "user-1", kind: "DEPOSIT", marketDate: "2025-01-02", amountUSD: money("101"), linkedTradeId: "buy", sequence: 1 }
    const trade: Trade = { eventType: "TRADE", id: "buy", userId: "user-1", kind: "BUY", symbol: "VTI", marketDate: "2025-01-02", priceUSD: price("100"), quantity: quantity("1"), commissionUSD: money("1"), capitalFlowId: "flow", sequence: 2 }
    const dividend: DividendEvent = { eventType: "DIVIDEND", id: "drip", userId: "user-1", kind: "DRIP", symbol: "VTI", marketDate: "2025-02-03", netUSD: money("10"), reinvestmentPriceUSD: price("100"), reinvestedQuantity: quantity("0.1"), sequence: 3 }
    const marketObservations: MarketObservation[] = [{ symbol: "VTI", marketDate: "2025-12-31", closeUSD: price("110"), source: "fixture", fetchedAt: "2026-01-01T00:00:00Z", freshness: "FRESH" }]
    const fxObservations: FxObservation[] = [
      { pair: "USDTRY", marketDate: "2025-01-02", rate: fxRate("1"), source: "fixture", fetchedAt: "2026-01-01T00:00:00Z", freshness: "FRESH" },
      { pair: "USDTRY", marketDate: "2025-02-03", rate: fxRate("1"), source: "fixture", fetchedAt: "2026-01-01T00:00:00Z", freshness: "FRESH" },
      { pair: "USDTRY", marketDate: "2025-12-31", rate: fxRate("1"), source: "fixture", fetchedAt: "2026-01-01T00:00:00Z", freshness: "FRESH" },
    ]

    const portfolio = calculateRealPortfolio({ asOf: "2025-12-31", capitalFlows: [capitalFlow], trades: [trade], dividends: [dividend], marketObservations, fxObservations })
    const summary = summarizeDividends({ asOf: "2025-12-31", dividends: [dividend], fxObservations })

    expect(portfolio.valueUSD.toString()).toBe("121")
    expect(portfolio.gainUSD.toString()).toBe("20")
    expect(summary.lifetimeNetUSD.toString()).toBe("10")
    expect(portfolio.valueUSD.minus(portfolio.netContributedUSD).toString()).toBe(portfolio.gainUSD.toString())
  })
})
