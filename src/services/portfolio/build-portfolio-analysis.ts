import { simulatePureBenchmark } from "../../domain/portfolio/benchmark"
import { summarizeDividends } from "../../domain/portfolio/dividends"
import { money, storedMoney } from "../../domain/portfolio/money"
import { calculateRealPortfolio } from "../../domain/portfolio/portfolio"
import type { QualityIssue } from "../../domain/portfolio/quality"
import { selectObservation } from "../../domain/portfolio/quality"
import { calculateXirr } from "../../domain/portfolio/returns"
import type {
  BenchmarkAnalysis,
  CapitalFlow,
  DividendEvent,
  MarketDate,
  PortfolioAnalysis,
  PortfolioAnalysisResponse,
  ReturnMetric,
  Trade,
} from "../../domain/portfolio/types"
import type { PortfolioRepositories, PortfolioSourceEvents } from "./repositories"

export interface BuildPortfolioAnalysisInput {
  userId: string
  asOf: MarketDate
  repositories: PortfolioRepositories
  hydrateObservations?: (input: {
    symbols: readonly string[]
    fromDate: MarketDate
    asOf: MarketDate
  }) => Promise<unknown>
}

function normalizeSourceEvents(events: PortfolioSourceEvents, userId: string): PortfolioSourceEvents {
  const allEvents = [...events.capitalFlows, ...events.trades, ...events.dividends]
  if (allEvents.some((event) => event.userId !== userId)) {
    throw new Error("Source-event ownership mismatch")
  }

  const normalizeTrade = (trade: Trade): Trade => ({ ...trade, symbol: trade.symbol.trim().toUpperCase() })
  const normalizeDividend = (dividend: DividendEvent): DividendEvent => ({
    ...dividend,
    symbol: dividend.symbol.trim().toUpperCase(),
  })

  return {
    capitalFlows: events.capitalFlows.map((flow) => ({ ...flow })),
    trades: events.trades.map(normalizeTrade),
    dividends: events.dividends.map(normalizeDividend),
  }
}

function investorCashFlows(
  capitalFlows: readonly CapitalFlow[],
  asOf: MarketDate,
  terminalValueUSD: ReturnType<typeof money>,
) {
  return [
    ...capitalFlows
      .filter((flow) => flow.marketDate <= asOf)
      .map((flow) => ({
        marketDate: flow.marketDate,
        amountUSD: flow.kind === "DEPOSIT" ? flow.amountUSD.negated() : flow.amountUSD,
      })),
    { marketDate: asOf, amountUSD: terminalValueUSD },
  ]
}

function unavailableTwr(): ReturnMetric {
  return {
    status: "unavailable",
    reason: "TWR requires dated performance-series valuation boundaries",
  }
}

function dedupeQualityIssues(issues: readonly QualityIssue[]): QualityIssue[] {
  const seen = new Set<string>()
  return issues.filter((issue) => {
    const key = [issue.code, issue.requestedDate, issue.effectiveDate ?? "", issue.symbol ?? ""].join("|")
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

export async function buildPortfolioAnalysis(
  input: BuildPortfolioAnalysisInput,
): Promise<PortfolioAnalysisResponse> {
  const [rawEvents, benchmarkDefinitions] = await Promise.all([
    input.repositories.sourceEvents.listForUser(input.userId, input.asOf),
    input.repositories.benchmarks.listForUser(input.userId),
  ])
  const events = normalizeSourceEvents(rawEvents, input.userId)
  if (benchmarkDefinitions.some((definition) => definition.userId !== input.userId)) {
    throw new Error("Benchmark ownership mismatch")
  }

  const eventDates = [...events.capitalFlows, ...events.trades, ...events.dividends]
    .map((event) => event.marketDate)
  const fromDate = eventDates.sort()[0] ?? input.asOf
  const symbols = [...new Set([
    ...events.trades.map((trade) => trade.symbol),
    ...events.dividends.map((dividend) => dividend.symbol),
    ...benchmarkDefinitions.map((definition) => definition.symbol.trim().toUpperCase()),
  ])].sort()

  await input.hydrateObservations?.({
    symbols,
    fromDate,
    asOf: input.asOf,
  })

  const [marketObservationGroups, fxObservations] = await Promise.all([
    Promise.all(symbols.map((symbol) => (
      input.repositories.marketData.listMarketObservations(symbol, fromDate, input.asOf)
    ))),
    input.repositories.marketData.listFxObservations("USDTRY", fromDate, input.asOf),
  ])
  const marketObservations = marketObservationGroups.flat()
  const real = calculateRealPortfolio({
    asOf: input.asOf,
    ...events,
    marketObservations,
    fxObservations,
  })
  const dividendSummary = summarizeDividends({
    asOf: input.asOf,
    dividends: events.dividends,
    fxObservations,
  })
  const portfolioQualityIssues = dedupeQualityIssues([
    ...real.qualityIssues,
    ...dividendSummary.qualityIssues,
  ])
  const portfolio: PortfolioAnalysis = {
    asOf: input.asOf,
    methodVersion: "pure-alternative-v1",
    valueUSD: real.valueUSD,
    valueTRY: real.valueTRY,
    depositsUSD: real.depositsUSD,
    withdrawalsUSD: real.withdrawalsUSD,
    netContributedUSD: real.netContributedUSD,
    netContributedTRY: real.netContributedTRY,
    commissionUSD: real.commissionUSD,
    cashUSD: real.cashUSD,
    gainUSD: real.gainUSD,
    gainTRY: real.gainTRY,
    simpleReturn: { status: "available", value: real.simpleReturnUSD },
    ...(real.simpleReturnTRY
      ? { simpleReturnTRY: { status: "available" as const, value: real.simpleReturnTRY } }
      : {}),
    xirr: calculateXirr(investorCashFlows(events.capitalFlows, input.asOf, real.valueUSD)),
    twr: unavailableTwr(),
    positions: real.positions,
    dividends: dividendSummary,
    qualityIssues: portfolioQualityIssues,
  }
  const valuationFx = selectObservation({
    mode: "VALUATION",
    requestedDate: input.asOf,
    observations: fxObservations,
    missingCode: "MISSING_FX",
  })

  const benchmarks: BenchmarkAnalysis[] = benchmarkDefinitions
    .slice()
    .sort((left, right) => left.sortOrder - right.sortOrder || left.symbol.localeCompare(right.symbol))
    .map((definition) => {
      const valuation = simulatePureBenchmark({
        symbol: definition.symbol,
        displayName: definition.displayName,
        asOf: input.asOf,
        capitalFlows: events.capitalFlows,
        trades: events.trades,
        dividends: events.dividends,
        observations: marketObservations,
      })
      const valueTRY = valuationFx.status === "available"
        ? storedMoney(valuation.valueUSD.times(valuationFx.observation.rate))
        : undefined
      return {
        symbol: valuation.symbol,
        displayName: valuation.displayName,
        method: valuation.method,
        units: valuation.units,
        valueUSD: valuation.valueUSD,
        ...(valueTRY ? { valueTRY } : {}),
        netContributedUSD: valuation.netContributedUSD,
        commissionUSD: valuation.commissionUSD,
        differenceFromPortfolioUSD: storedMoney(real.valueUSD.minus(valuation.valueUSD)),
        ...(valueTRY && real.valueTRY
          ? { differenceFromPortfolioTRY: storedMoney(real.valueTRY.minus(valueTRY)) }
          : {}),
        simpleReturn: { status: "available", value: valuation.simpleReturn },
        xirr: calculateXirr(investorCashFlows(events.capitalFlows, input.asOf, valuation.valueUSD)),
        twr: unavailableTwr(),
        qualityIssues: valuation.qualityIssues,
      }
    })

  return {
    asOf: input.asOf,
    methodVersion: "pure-alternative-v1",
    portfolio,
    benchmarks,
    dividends: dividendSummary,
    qualityIssues: dedupeQualityIssues([
      ...portfolioQualityIssues,
      ...benchmarks.flatMap((benchmark) => benchmark.qualityIssues),
    ]),
  }
}
