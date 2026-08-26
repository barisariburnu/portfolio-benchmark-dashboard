import type Decimal from "decimal.js"

import type { FxRate, Money, Price, Quantity } from "./money"
import type { ObservationFreshness, QualityIssue } from "./quality"

export type MarketDate = string
export type Instant = string
export type CapitalFlowKind = "DEPOSIT" | "WITHDRAWAL"
export type TradeKind = "BUY" | "SELL"
export type DividendKind = "DRIP" | "CASH"

interface SourceEventBase {
  id: string
  userId: string
  marketDate: MarketDate
  sequence: number
  notes?: string
  createdAt?: Instant
  updatedAt?: Instant
  reversedAt?: Instant
  reversalReason?: string
}

export interface CapitalFlow extends SourceEventBase {
  eventType: "CAPITAL_FLOW"
  kind: CapitalFlowKind
  amountUSD: Money
  linkedTradeId?: string
}

export interface Trade extends SourceEventBase {
  eventType: "TRADE"
  kind: TradeKind
  symbol: string
  priceUSD: Price
  quantity: Quantity
  commissionUSD: Money
  capitalFlowId?: string
}

export interface DividendEvent extends SourceEventBase {
  eventType: "DIVIDEND"
  kind: DividendKind
  symbol: string
  grossUSD?: Money
  withholdingUSD?: Money
  netUSD: Money
  reinvestmentPriceUSD?: Price
  reinvestedQuantity?: Quantity
}

export type PortfolioSourceEvent = CapitalFlow | Trade | DividendEvent

interface ObservationBase {
  marketDate: MarketDate
  source: string
  fetchedAt: Instant
  freshness: ObservationFreshness
}

export interface MarketObservation extends ObservationBase {
  symbol: string
  closeUSD?: Price
  adjustedCloseUSD?: Price
}

export interface FxObservation extends ObservationBase {
  pair: "USDTRY"
  rate: FxRate
}

export interface PositionLot {
  id: string
  sourceEventId: string
  symbol: string
  openedOn: MarketDate
  originalQuantity: Quantity
  remainingQuantity: Quantity
  unitCostUSD: Price
  kind: "BUY" | "DRIP"
}

export interface Position {
  symbol: string
  quantity: Quantity
  averageCostUSD: Price
  costBasisUSD: Money
  currentPriceUSD: Price
  valueUSD: Money
  valueTRY?: Money
  gainUSD: Money
  simpleReturn: Decimal
  allocation: Decimal
  lots: readonly PositionLot[]
}

export type ReturnMetric =
  | { status: "available"; value: Decimal }
  | { status: "unavailable"; reason: string }

export interface DividendBreakdown {
  key: string
  netUSD: Money
  netTRY?: Money
  grossUSD?: Money
  withholdingUSD?: Money
}

export interface DividendSummary {
  lifetimeNetUSD: Money
  lifetimeNetTRY?: Money
  yearToDateNetUSD: Money
  yearToDateNetTRY?: Money
  knownGrossUSD: Money
  knownWithholdingUSD: Money
  bySymbol: readonly DividendBreakdown[]
  byType: readonly DividendBreakdown[]
  byMonth: readonly DividendBreakdown[]
  events: readonly DividendIncomeEvent[]
}

export interface DividendIncomeEvent {
  id: string
  marketDate: MarketDate
  symbol: string
  kind: DividendKind
  grossUSD?: Money
  withholdingUSD?: Money
  netUSD: Money
  netTRY?: Money
  fxMarketDate?: MarketDate
  fxRate?: FxRate
}

export interface PortfolioAnalysis {
  asOf: MarketDate
  methodVersion: "pure-alternative-v1"
  valueUSD: Money
  valueTRY?: Money
  depositsUSD: Money
  withdrawalsUSD: Money
  netContributedUSD: Money
  netContributedTRY?: Money
  commissionUSD: Money
  cashUSD: Money
  gainUSD: Money
  gainTRY?: Money
  simpleReturn: ReturnMetric
  simpleReturnTRY?: ReturnMetric
  xirr: ReturnMetric
  twr: ReturnMetric
  positions: readonly Position[]
  dividends: DividendSummary
  qualityIssues: readonly QualityIssue[]
}

export interface BenchmarkDefinition {
  id: string
  userId: string
  symbol: string
  displayName: string
  sortOrder: number
  methodologyVersion: "pure-adjusted-close"
}

export interface BenchmarkAnalysis {
  symbol: string
  displayName: string
  method: "pure-adjusted-close"
  units: Decimal
  valueUSD: Money
  valueTRY?: Money
  netContributedUSD: Money
  commissionUSD: Money
  differenceFromPortfolioUSD: Money
  differenceFromPortfolioTRY?: Money
  simpleReturn: ReturnMetric
  xirr: ReturnMetric
  twr: ReturnMetric
  qualityIssues: readonly QualityIssue[]
}

export interface PortfolioAnalysisResponse {
  asOf: MarketDate
  methodVersion: "pure-alternative-v1"
  portfolio: PortfolioAnalysis
  benchmarks: readonly BenchmarkAnalysis[]
  dividends: DividendSummary
  qualityIssues: readonly QualityIssue[]
}
