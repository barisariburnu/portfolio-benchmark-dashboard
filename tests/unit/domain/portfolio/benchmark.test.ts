import { describe, expect, it } from "vitest"

import { simulatePureBenchmark, BenchmarkWithdrawalError } from "@/domain/portfolio/benchmark"
import { UnavailableObservationError } from "@/domain/portfolio/observation-error"
import { money, price, quantity } from "@/domain/portfolio/money"
import type { CapitalFlow, DividendEvent, MarketObservation, Trade } from "@/domain/portfolio/types"
import { goldenPortfolio } from "../../../fixtures/golden-portfolio"

const capitalFlows: CapitalFlow[] = [
  { eventType: "CAPITAL_FLOW", id: "flow-001", userId: "user-1", kind: "DEPOSIT", marketDate: "2024-01-02", amountUSD: money("1001"), linkedTradeId: "buy-001", sequence: 1 },
  { eventType: "CAPITAL_FLOW", id: "flow-002", userId: "user-1", kind: "WITHDRAWAL", marketDate: "2024-10-01", amountUSD: money("100"), sequence: 6 },
  { eventType: "CAPITAL_FLOW", id: "flow-003", userId: "user-1", kind: "DEPOSIT", marketDate: "2025-01-04", amountUSD: money("501"), linkedTradeId: "buy-003", sequence: 7 },
]

const trades: Trade[] = [
  { eventType: "TRADE", id: "buy-001", userId: "user-1", kind: "BUY", symbol: "AAPL", marketDate: "2024-01-02", priceUSD: price("100"), quantity: quantity("10"), commissionUSD: money("1"), capitalFlowId: "flow-001", sequence: 2 },
  { eventType: "TRADE", id: "sell-001", userId: "user-1", kind: "SELL", symbol: "AAPL", marketDate: "2024-09-02", priceUSD: price("120"), quantity: quantity("2"), commissionUSD: money("1"), sequence: 5 },
  { eventType: "TRADE", id: "buy-003", userId: "user-1", kind: "BUY", symbol: "MSFT", marketDate: "2025-01-04", priceUSD: price("100"), quantity: quantity("5"), commissionUSD: money("1"), capitalFlowId: "flow-003", sequence: 8 },
]

const dividends: DividendEvent[] = [
  { eventType: "DIVIDEND", id: "drip-001", userId: "user-1", kind: "DRIP", symbol: "AAPL", marketDate: "2024-03-15", netUSD: money("20"), reinvestmentPriceUSD: price("100"), reinvestedQuantity: quantity("0.2"), sequence: 3 },
  { eventType: "DIVIDEND", id: "cash-001", userId: "user-1", kind: "CASH", symbol: "AAPL", marketDate: "2024-06-15", netUSD: money("8"), sequence: 4 },
]

const observations: MarketObservation[] = goldenPortfolio.marketObservations
  .filter((observation) => observation.symbol === "VTI")
  .map((observation) => ({
    symbol: observation.symbol,
    marketDate: observation.marketDate,
    closeUSD: price(observation.closeUSD),
    adjustedCloseUSD: price(observation.adjustedCloseUSD),
    source: observation.source,
    fetchedAt: observation.fetchedAt,
    freshness: observation.freshness,
  }))

describe("pure adjusted-close benchmark", () => {
  it("invests only external deposits after linked normal BUY commission", () => {
    const result = simulatePureBenchmark({
      symbol: "VTI",
      displayName: "Total US Market",
      asOf: goldenPortfolio.asOf,
      capitalFlows,
      trades,
      dividends,
      observations,
    })

    expect(result.units.toFixed(12)).toBe(goldenPortfolio.expected.benchmark.units)
    expect(result.valueUSD.toFixed(2)).toBe(goldenPortfolio.expected.benchmark.valueUSD)
    expect(result.netContributedUSD.toFixed(2)).toBe(goldenPortfolio.expected.netContributedUSD)
    expect(result.commissionUSD.toFixed(2)).toBe("2.00")
  })

  it("does not copy a real cash dividend into the benchmark", () => {
    const withDividends = simulatePureBenchmark({ symbol: "VTI", displayName: "VTI", asOf: goldenPortfolio.asOf, capitalFlows, trades, dividends, observations })
    const withoutCash = simulatePureBenchmark({ symbol: "VTI", displayName: "VTI", asOf: goldenPortfolio.asOf, capitalFlows, trades, dividends: dividends.filter((event) => event.kind !== "CASH"), observations })

    expect(withDividends.valueUSD.toString()).toBe(withoutCash.valueUSD.toString())
    expect(withDividends.units.toString()).toBe(withoutCash.units.toString())
  })

  it("does not copy a real DRIP into the benchmark", () => {
    const withDividends = simulatePureBenchmark({ symbol: "VTI", displayName: "VTI", asOf: goldenPortfolio.asOf, capitalFlows, trades, dividends, observations })
    const withoutDrip = simulatePureBenchmark({ symbol: "VTI", displayName: "VTI", asOf: goldenPortfolio.asOf, capitalFlows, trades, dividends: dividends.filter((event) => event.kind !== "DRIP"), observations })

    expect(withDividends.valueUSD.toString()).toBe(withoutDrip.valueUSD.toString())
    expect(withDividends.units.toString()).toBe(withoutDrip.units.toString())
  })

  it("does not mirror a real sale that was not an external withdrawal", () => {
    const withSale = simulatePureBenchmark({ symbol: "VTI", displayName: "VTI", asOf: goldenPortfolio.asOf, capitalFlows, trades, dividends, observations })
    const withoutSale = simulatePureBenchmark({ symbol: "VTI", displayName: "VTI", asOf: goldenPortfolio.asOf, capitalFlows, trades: trades.filter((trade) => trade.kind !== "SELL"), dividends, observations })

    expect(withSale.valueUSD.toString()).toBe(withoutSale.valueUSD.toString())
  })

  it("uses the first subsequent adjusted observation and discloses its effective date", () => {
    const result = simulatePureBenchmark({ symbol: "VTI", displayName: "VTI", asOf: goldenPortfolio.asOf, capitalFlows, trades, dividends, observations })

    expect(result.effectiveDates["flow-003"]).toBe("2025-01-06")
    expect(result.qualityIssues.some((issue) => issue.code === "FALLBACK_DATE" && issue.requestedDate === "2025-01-04")).toBe(true)
  })

  it("rejects an external withdrawal that exceeds benchmark value", () => {
    const excessiveWithdrawal: CapitalFlow = {
      eventType: "CAPITAL_FLOW",
      id: "withdraw-all",
      userId: "user-1",
      kind: "WITHDRAWAL",
      marketDate: "2024-10-01",
      amountUSD: money("5000"),
      sequence: 6,
    }

    expect(() => simulatePureBenchmark({
      symbol: "VTI",
      displayName: "VTI",
      asOf: goldenPortfolio.asOf,
      capitalFlows: [capitalFlows[0], excessiveWithdrawal],
      trades,
      dividends,
      observations,
    })).toThrowError(BenchmarkWithdrawalError)
  })

  it("represents benchmark distributions exactly once through adjusted close", () => {
    const deposit: CapitalFlow = {
      eventType: "CAPITAL_FLOW", id: "deposit", userId: "user-1", kind: "DEPOSIT",
      marketDate: "2025-01-02", amountUSD: money("100"), sequence: 1,
    }
    const cashDividend: DividendEvent = {
      eventType: "DIVIDEND", id: "cash", userId: "user-1", kind: "CASH", symbol: "VTI",
      marketDate: "2025-01-03", netUSD: money("10"), sequence: 2,
    }
    const distributionObservations: MarketObservation[] = [
      { symbol: "VTI", marketDate: "2025-01-02", closeUSD: price("100"), adjustedCloseUSD: price("100"), source: "fixture", fetchedAt: "2025-01-04T00:00:00Z", freshness: "FRESH" },
      { symbol: "VTI", marketDate: "2025-01-03", closeUSD: price("110"), adjustedCloseUSD: price("100"), source: "fixture", fetchedAt: "2025-01-04T00:00:00Z", freshness: "FRESH" },
    ]

    const result = simulatePureBenchmark({
      symbol: "VTI", displayName: "VTI", asOf: "2025-01-03",
      capitalFlows: [deposit], trades: [], dividends: [cashDividend],
      observations: distributionObservations,
    })

    expect(result.units.toString()).toBe("1")
    expect(result.valueUSD.toString()).toBe("100")
    expect(result.commissionUSD.toString()).toBe("0")
  })

  it("throws the unified typed issue when adjusted total-return observations are missing", () => {
    try {
      simulatePureBenchmark({
        symbol: "VTI",
        displayName: "VTI",
        asOf: goldenPortfolio.asOf,
        capitalFlows,
        trades,
        dividends,
        observations: [],
      })
      throw new Error("Expected unavailable benchmark observation")
    } catch (error) {
      expect(error).toBeInstanceOf(UnavailableObservationError)
      expect((error as UnavailableObservationError).issues).toContainEqual(expect.objectContaining({
        code: "UNSUPPORTED_TOTAL_RETURN",
        requestedDate: "2024-01-02",
        symbol: "VTI",
      }))
    }
  })
})
