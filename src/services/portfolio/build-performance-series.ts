import Decimal from "decimal.js"

import { simulatePureBenchmark } from "../../domain/portfolio/benchmark"
import { storedMoney, type Money } from "../../domain/portfolio/money"
import { calculateRealPortfolio } from "../../domain/portfolio/portfolio"
import type { QualityIssue } from "../../domain/portfolio/quality"
import { selectObservation } from "../../domain/portfolio/quality"
import { calculateTwr, type TwrSubperiod } from "../../domain/portfolio/returns"
import type {
  CapitalFlow,
  DividendEvent,
  FxObservation,
  MarketDate,
  MarketObservation,
  ReturnMetric,
  Trade,
} from "../../domain/portfolio/types"

export interface PerformanceBenchmarkDefinition {
  symbol: string
  displayName: string
}

export interface BuildPerformanceSeriesInput {
  fromDate: MarketDate
  asOf: MarketDate
  capitalFlows: readonly CapitalFlow[]
  trades: readonly Trade[]
  dividends: readonly DividendEvent[]
  marketObservations: readonly MarketObservation[]
  fxObservations: readonly FxObservation[]
  benchmarks: readonly PerformanceBenchmarkDefinition[]
}

export type SeriesValue =
  | { status: "available"; valueUSD: Money; valueTRY?: Money; simpleReturn: Decimal; simpleReturnTRY?: Decimal }
  | { status: "unavailable"; reason: string }

export interface PerformancePoint {
  marketDate: MarketDate
  portfolio: SeriesValue
  benchmarks: Record<string, SeriesValue>
  qualityIssues: QualityIssue[]
}

export interface PerformanceMarker {
  id: string
  marketDate: MarketDate
  kind: "DEPOSIT" | "WITHDRAWAL" | "BUY" | "SELL" | "DRIP" | "CASH"
  symbol?: string
}

export interface PerformanceSeries {
  points: PerformancePoint[]
  markers: PerformanceMarker[]
  portfolioTwr: ReturnMetric
  benchmarkTwrs: Record<string, ReturnMetric>
  qualityIssues: QualityIssue[]
}

function eventKind(event: CapitalFlow | Trade | DividendEvent): PerformanceMarker["kind"] {
  return event.kind
}

function unavailableTwr(reason: string): ReturnMetric {
  return { status: "unavailable", reason }
}

function twrFromPoints(
  points: readonly PerformancePoint[],
  selector: (point: PerformancePoint) => SeriesValue | undefined,
  capitalFlows: readonly CapitalFlow[],
): ReturnMetric {
  const periods: TwrSubperiod[] = []
  for (let index = 1; index < points.length; index += 1) {
    const previous = selector(points[index - 1])
    const current = selector(points[index])
    if (!previous || !current || previous.status === "unavailable" || current.status === "unavailable") {
      return unavailableTwr("TWR is unavailable because a required series valuation is missing")
    }
    const externalFlowAtStart = capitalFlows
      .filter((flow) => flow.marketDate === points[index].marketDate)
      .reduce((total, flow) => (
        flow.kind === "DEPOSIT" ? total.plus(flow.amountUSD) : total.minus(flow.amountUSD)
      ), new Decimal(0))
    periods.push({
      openingValueUSD: previous.valueUSD,
      externalFlowAtStartUSD: externalFlowAtStart,
      closingValueUSD: current.valueUSD,
    })
  }

  return periods.length > 0
    ? calculateTwr(periods)
    : unavailableTwr("TWR requires at least two available series valuations")
}

export function buildPerformanceSeries(input: BuildPerformanceSeriesInput): PerformanceSeries {
  const dates = [...new Set(input.marketObservations
    .map((observation) => observation.marketDate)
    .filter((marketDate) => marketDate >= input.fromDate && marketDate <= input.asOf))]
    .sort()
  const points: PerformancePoint[] = []
  const allQualityIssues: QualityIssue[] = []

  for (const marketDate of dates) {
    const pointQualityIssues: QualityIssue[] = []
    let portfolio: SeriesValue
    try {
      const valuation = calculateRealPortfolio({
        asOf: marketDate,
        capitalFlows: input.capitalFlows,
        trades: input.trades,
        dividends: input.dividends,
        marketObservations: input.marketObservations,
        fxObservations: input.fxObservations,
      })
      pointQualityIssues.push(...valuation.qualityIssues)
      portfolio = {
        status: "available",
        valueUSD: valuation.valueUSD,
        ...(valuation.valueTRY ? { valueTRY: valuation.valueTRY } : {}),
        simpleReturn: valuation.simpleReturnUSD,
        ...(valuation.simpleReturnTRY ? { simpleReturnTRY: valuation.simpleReturnTRY } : {}),
      }
    } catch (error) {
      const reason = error instanceof Error ? error.message : "Portfolio valuation failed"
      portfolio = { status: "unavailable", reason }
      pointQualityIssues.push({
        code: "MISSING_PRICE",
        message: reason,
        requestedDate: marketDate,
      })
    }

    const benchmarks: Record<string, SeriesValue> = {}
    for (const definition of input.benchmarks) {
      const symbol = definition.symbol.trim().toUpperCase()
      try {
        const valuation = simulatePureBenchmark({
          symbol,
          displayName: definition.displayName,
          asOf: marketDate,
          capitalFlows: input.capitalFlows,
          trades: input.trades,
          dividends: input.dividends,
          observations: input.marketObservations,
        })
        const selectedFx = selectObservation({
          mode: "VALUATION",
          requestedDate: marketDate,
          observations: input.fxObservations,
          missingCode: "MISSING_FX",
        })
        const valueTRY = selectedFx.status === "available"
          ? storedMoney(valuation.valueUSD.times(selectedFx.observation.rate))
          : undefined
        pointQualityIssues.push(...valuation.qualityIssues)
        benchmarks[symbol] = {
          status: "available",
          valueUSD: valuation.valueUSD,
          ...(valueTRY ? { valueTRY } : {}),
          simpleReturn: valuation.simpleReturn,
        }
      } catch (error) {
        benchmarks[symbol] = {
          status: "unavailable",
          reason: error instanceof Error ? error.message : "Benchmark valuation failed",
        }
      }
    }

    points.push({ marketDate, portfolio, benchmarks, qualityIssues: pointQualityIssues })
    allQualityIssues.push(...pointQualityIssues)
  }

  const sourceEvents = [...input.capitalFlows, ...input.trades, ...input.dividends]
    .filter((event) => event.marketDate >= input.fromDate && event.marketDate <= input.asOf)
    .sort((left, right) => (
      left.marketDate.localeCompare(right.marketDate)
      || left.sequence - right.sequence
      || left.id.localeCompare(right.id)
    ))
  const markers: PerformanceMarker[] = sourceEvents.map((event) => ({
    id: event.id,
    marketDate: event.marketDate,
    kind: eventKind(event),
    ...(event.eventType === "CAPITAL_FLOW" ? {} : { symbol: event.symbol }),
  }))
  const benchmarkTwrs = Object.fromEntries(input.benchmarks.map((definition) => {
    const symbol = definition.symbol.trim().toUpperCase()
    return [symbol, twrFromPoints(points, (point) => point.benchmarks[symbol], input.capitalFlows)]
  }))

  return {
    points,
    markers,
    portfolioTwr: twrFromPoints(points, (point) => point.portfolio, input.capitalFlows),
    benchmarkTwrs,
    qualityIssues: allQualityIssues,
  }
}
