import Decimal from "decimal.js"

import { simulatePureBenchmark } from "../../domain/portfolio/benchmark"
import type { Money } from "../../domain/portfolio/money"
import {
  sanitizedObservationIssues,
  UnavailableObservationError,
} from "../../domain/portfolio/observation-error"
import { calculateRealPortfolio } from "../../domain/portfolio/portfolio"
import type { QualityIssue } from "../../domain/portfolio/quality"
import { calculateTwr, type TwrSubperiod } from "../../domain/portfolio/returns"
import type {
  CapitalFlow,
  DividendEvent,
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
  benchmarks: readonly PerformanceBenchmarkDefinition[]
  benchmarkIssues?: readonly QualityIssue[]
}

export type SeriesValue =
  | { status: "available"; valueUSD: Money; simpleReturn: Decimal }
  | { status: "unavailable"; reason: string; qualityIssues: QualityIssue[] }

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
  const benchmarkIssues = input.benchmarkIssues ?? []
  const dates = [...new Set([
    ...input.marketObservations
    .map((observation) => observation.marketDate)
    .filter((marketDate) => marketDate >= input.fromDate && marketDate <= input.asOf),
    ...(benchmarkIssues.length > 0 ? [input.asOf] : []),
  ])]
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
      })
      pointQualityIssues.push(...valuation.qualityIssues)
      portfolio = {
        status: "available",
        valueUSD: valuation.valueUSD,
        simpleReturn: valuation.simpleReturnUSD,
      }
    } catch (error) {
      const reason = error instanceof Error ? error.message : "Portfolio valuation failed"
      const qualityIssues = error instanceof UnavailableObservationError
        ? sanitizedObservationIssues(error)
        : [{
          code: "MISSING_PRICE" as const,
          message: reason,
          requestedDate: marketDate,
        }]
      portfolio = { status: "unavailable", reason, qualityIssues }
      pointQualityIssues.push(...qualityIssues)
    }

    const benchmarks: Record<string, SeriesValue> = {}
    for (const definition of input.benchmarks) {
      const symbol = definition.symbol.trim().toUpperCase()
      const explicitIssues = benchmarkIssues.filter((issue) => (
        issue.symbol?.trim().toUpperCase() === symbol
        && issue.requestedDate === marketDate
      ))
      if (explicitIssues.length > 0) {
        const reason = explicitIssues.map((issue) => issue.message).join(" ")
        benchmarks[symbol] = {
          status: "unavailable",
          reason,
          qualityIssues: [...explicitIssues],
        }
        pointQualityIssues.push(...explicitIssues)
        continue
      }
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
        pointQualityIssues.push(...valuation.qualityIssues)
        benchmarks[symbol] = {
          status: "available",
          valueUSD: valuation.valueUSD,
          simpleReturn: valuation.simpleReturn,
        }
      } catch (error) {
        const reason = error instanceof Error ? error.message : "Benchmark valuation failed"
        const qualityIssues = error instanceof UnavailableObservationError
          ? sanitizedObservationIssues(error)
          : [{
            code: "UNSUPPORTED_TOTAL_RETURN" as const,
            message: reason,
            requestedDate: marketDate,
            symbol,
          }]
        benchmarks[symbol] = {
          status: "unavailable",
          reason,
          qualityIssues,
        }
        pointQualityIssues.push(...qualityIssues)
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
