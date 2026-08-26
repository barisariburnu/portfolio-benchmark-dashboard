import Decimal from "decimal.js"

import { storedMoney } from "./money"
import { selectObservation, type QualityIssue } from "./quality"
import type {
  DividendBreakdown,
  DividendEvent,
  DividendIncomeEvent,
  DividendKind,
  DividendSummary,
  FxObservation,
  MarketDate,
} from "./types"

const RECONCILIATION_TOLERANCE = new Decimal("0.000001")

export interface SummarizeDividendsInput {
  asOf: MarketDate
  dividends: readonly DividendEvent[]
  fxObservations: readonly FxObservation[]
}

export interface DividendSummaryResult extends DividendSummary {
  qualityIssues: QualityIssue[]
}

interface MutableBreakdown {
  netUSD: Decimal
  netTRY: Decimal
  knownGrossUSD: Decimal
  knownWithholdingUSD: Decimal
  tryComplete: boolean
}

function emptyBreakdown(): MutableBreakdown {
  return {
    netUSD: new Decimal(0),
    netTRY: new Decimal(0),
    knownGrossUSD: new Decimal(0),
    knownWithholdingUSD: new Decimal(0),
    tryComplete: true,
  }
}

function validateDividend(event: DividendEvent): void {
  if (!event.netUSD.isPositive() || event.netUSD.isZero()) {
    throw new RangeError(`Dividend ${event.id} net value must be positive`)
  }
  if (event.grossUSD && (!event.grossUSD.isPositive() || event.grossUSD.isZero())) {
    throw new RangeError(`Dividend ${event.id} gross value must be positive`)
  }
  if (event.withholdingUSD?.isNegative()) {
    throw new RangeError(`Dividend ${event.id} withholding cannot be negative`)
  }
  if (event.withholdingUSD && !event.grossUSD) {
    throw new TypeError(`Dividend ${event.id} cannot have withholding without gross value`)
  }
  if (event.grossUSD && event.withholdingUSD) {
    const difference = event.grossUSD.minus(event.withholdingUSD).minus(event.netUSD).abs()
    if (difference.gt(RECONCILIATION_TOLERANCE)) {
      throw new RangeError(`Dividend ${event.id} gross minus withholding must equal net received`)
    }
  }

  if (event.kind === "DRIP") {
    if (!event.reinvestmentPriceUSD || !event.reinvestedQuantity) {
      throw new TypeError(`DRIP dividend ${event.id} requires reinvestment price and quantity`)
    }
    const difference = event.reinvestmentPriceUSD
      .times(event.reinvestedQuantity)
      .minus(event.netUSD)
      .abs()
    if (difference.gt(RECONCILIATION_TOLERANCE)) {
      throw new RangeError(`DRIP dividend ${event.id} reinvestment value must equal net received`)
    }
  }
}

function addEvent(
  aggregate: MutableBreakdown,
  event: DividendEvent,
  translatedNet: Decimal | undefined,
): void {
  aggregate.netUSD = aggregate.netUSD.plus(event.netUSD)
  if (event.grossUSD) aggregate.knownGrossUSD = aggregate.knownGrossUSD.plus(event.grossUSD)
  if (event.withholdingUSD) {
    aggregate.knownWithholdingUSD = aggregate.knownWithholdingUSD.plus(event.withholdingUSD)
  }
  if (translatedNet) {
    aggregate.netTRY = aggregate.netTRY.plus(translatedNet)
  } else {
    aggregate.tryComplete = false
  }
}

function toBreakdown(key: string, aggregate: MutableBreakdown): DividendBreakdown {
  return {
    key,
    netUSD: storedMoney(aggregate.netUSD),
    ...(aggregate.tryComplete ? { netTRY: storedMoney(aggregate.netTRY) } : {}),
    grossUSD: storedMoney(aggregate.knownGrossUSD),
    withholdingUSD: storedMoney(aggregate.knownWithholdingUSD),
  }
}

export function summarizeDividends(input: SummarizeDividendsInput): DividendSummaryResult {
  const relevant = input.dividends
    .filter((event) => event.marketDate <= input.asOf)
    .sort((left, right) => (
      left.marketDate.localeCompare(right.marketDate)
      || left.sequence - right.sequence
      || left.id.localeCompare(right.id)
    ))
  const year = input.asOf.slice(0, 4)
  const lifetime = emptyBreakdown()
  const yearToDate = emptyBreakdown()
  const bySymbol = new Map<string, MutableBreakdown>()
  const byType = new Map<DividendKind, MutableBreakdown>()
  const byMonth = new Map<string, MutableBreakdown>()
  const events: DividendIncomeEvent[] = []
  const qualityIssues: QualityIssue[] = []

  for (const event of relevant) {
    validateDividend(event)
    const selectedFx = selectObservation({
      mode: "EVENT",
      requestedDate: event.marketDate,
      observations: input.fxObservations,
      missingCode: "MISSING_FX",
      symbol: event.symbol,
    })
    qualityIssues.push(...selectedFx.qualityIssues)
    const translatedNet = selectedFx.status === "available"
      ? event.netUSD.times(selectedFx.observation.rate)
      : undefined

    const symbolAggregate = bySymbol.get(event.symbol) ?? emptyBreakdown()
    const typeAggregate = byType.get(event.kind) ?? emptyBreakdown()
    const monthKey = event.marketDate.slice(0, 7)
    const monthAggregate = byMonth.get(monthKey) ?? emptyBreakdown()
    addEvent(lifetime, event, translatedNet)
    addEvent(symbolAggregate, event, translatedNet)
    addEvent(typeAggregate, event, translatedNet)
    addEvent(monthAggregate, event, translatedNet)
    bySymbol.set(event.symbol, symbolAggregate)
    byType.set(event.kind, typeAggregate)
    byMonth.set(monthKey, monthAggregate)
    events.push({
      id: event.id,
      marketDate: event.marketDate,
      symbol: event.symbol,
      kind: event.kind,
      ...(event.grossUSD ? { grossUSD: storedMoney(event.grossUSD) } : {}),
      ...(event.withholdingUSD ? { withholdingUSD: storedMoney(event.withholdingUSD) } : {}),
      netUSD: storedMoney(event.netUSD),
      ...(translatedNet ? { netTRY: storedMoney(translatedNet) } : {}),
      ...(selectedFx.status === "available" ? {
        fxMarketDate: selectedFx.effectiveDate,
        fxRate: selectedFx.observation.rate,
      } : {}),
    })

    if (event.marketDate.startsWith(`${year}-`)) {
      addEvent(yearToDate, event, translatedNet)
    }
  }

  return {
    lifetimeNetUSD: storedMoney(lifetime.netUSD),
    ...(lifetime.tryComplete ? { lifetimeNetTRY: storedMoney(lifetime.netTRY) } : {}),
    yearToDateNetUSD: storedMoney(yearToDate.netUSD),
    ...(yearToDate.tryComplete ? { yearToDateNetTRY: storedMoney(yearToDate.netTRY) } : {}),
    knownGrossUSD: storedMoney(lifetime.knownGrossUSD),
    knownWithholdingUSD: storedMoney(lifetime.knownWithholdingUSD),
    bySymbol: [...bySymbol.entries()]
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, aggregate]) => toBreakdown(key, aggregate)),
    byType: (["DRIP", "CASH"] as const)
      .filter((kind) => byType.has(kind))
      .map((kind) => toBreakdown(kind, byType.get(kind)!)),
    byMonth: [...byMonth.entries()]
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, aggregate]) => toBreakdown(key, aggregate)),
    events,
    qualityIssues,
  }
}
