import Decimal from "decimal.js"

import { money, storedMoney } from "./money"
import { selectObservation, type QualityIssue } from "./quality"
import type {
  CapitalFlow,
  DividendEvent,
  MarketDate,
  MarketObservation,
  Trade,
} from "./types"

export class BenchmarkWithdrawalError extends RangeError {
  readonly flowId: string
  readonly requestedUSD: string
  readonly availableUSD: string

  constructor(flowId: string, requestedUSD: Decimal.Value, availableUSD: Decimal.Value) {
    const requested = new Decimal(requestedUSD).toFixed()
    const available = new Decimal(availableUSD).toFixed()
    super(`Benchmark withdrawal ${flowId} requests ${requested} USD; only ${available} USD is available`)
    this.name = "BenchmarkWithdrawalError"
    this.flowId = flowId
    this.requestedUSD = requested
    this.availableUSD = available
  }
}

export class BenchmarkDataUnavailableError extends Error {
  readonly qualityIssues: readonly QualityIssue[]

  constructor(symbol: string, qualityIssues: readonly QualityIssue[]) {
    super(`Pure benchmark ${symbol} is unavailable because adjusted-close data is missing`)
    this.name = "BenchmarkDataUnavailableError"
    this.qualityIssues = qualityIssues
  }
}

export interface SimulatePureBenchmarkInput {
  symbol: string
  displayName: string
  asOf: MarketDate
  capitalFlows: readonly CapitalFlow[]
  trades: readonly Trade[]
  dividends: readonly DividendEvent[]
  observations: readonly MarketObservation[]
}

export interface PureBenchmarkValuation {
  symbol: string
  displayName: string
  method: "pure-adjusted-close"
  units: Decimal
  valueUSD: ReturnType<typeof storedMoney>
  depositsUSD: ReturnType<typeof storedMoney>
  withdrawalsUSD: ReturnType<typeof storedMoney>
  netContributedUSD: ReturnType<typeof storedMoney>
  commissionUSD: ReturnType<typeof storedMoney>
  simpleReturn: Decimal
  effectiveDates: Record<string, MarketDate>
  qualityIssues: QualityIssue[]
}

function linkedBuyCommission(flow: CapitalFlow, trades: readonly Trade[]): Decimal {
  if (flow.kind !== "DEPOSIT") return new Decimal(0)

  const linkedTrade = trades.find((trade) => (
    trade.kind === "BUY"
    && (trade.id === flow.linkedTradeId || trade.capitalFlowId === flow.id)
  ))
  return linkedTrade ? new Decimal(linkedTrade.commissionUSD) : new Decimal(0)
}

function adjustedObservations(
  symbol: string,
  observations: readonly MarketObservation[],
): Array<MarketObservation & { adjustedCloseUSD: NonNullable<MarketObservation["adjustedCloseUSD"]> }> {
  return observations.filter(
    (observation): observation is MarketObservation & { adjustedCloseUSD: NonNullable<MarketObservation["adjustedCloseUSD"]> } => (
      observation.symbol === symbol && observation.adjustedCloseUSD !== undefined
    ),
  )
}

export function simulatePureBenchmark(input: SimulatePureBenchmarkInput): PureBenchmarkValuation {
  const symbol = input.symbol.trim().toUpperCase()
  const observations = adjustedObservations(symbol, input.observations)
  const flows = input.capitalFlows
    .filter((flow) => flow.marketDate <= input.asOf)
    .sort((left, right) => (
      left.marketDate.localeCompare(right.marketDate)
      || left.sequence - right.sequence
      || left.id.localeCompare(right.id)
    ))
  const qualityIssues: QualityIssue[] = []
  const effectiveDates: Record<string, MarketDate> = {}
  let units = new Decimal(0)
  let deposits = new Decimal(0)
  let withdrawals = new Decimal(0)
  let commissions = new Decimal(0)

  for (const flow of flows) {
    const selected = selectObservation({
      mode: "EVENT",
      requestedDate: flow.marketDate,
      observations,
      missingCode: "UNSUPPORTED_TOTAL_RETURN",
      symbol,
    })
    qualityIssues.push(...selected.qualityIssues)
    if (selected.status === "unavailable") {
      throw new BenchmarkDataUnavailableError(symbol, qualityIssues)
    }

    effectiveDates[flow.id] = selected.effectiveDate
    const adjustedPrice = selected.observation.adjustedCloseUSD

    if (flow.kind === "DEPOSIT") {
      const commission = linkedBuyCommission(flow, input.trades)
      if (commission.gt(flow.amountUSD)) {
        throw new RangeError(`Linked BUY commission exceeds deposit ${flow.id}`)
      }
      deposits = deposits.plus(flow.amountUSD)
      commissions = commissions.plus(commission)
      units = units.plus(flow.amountUSD.minus(commission).div(adjustedPrice))
    } else {
      const availableValue = units.times(adjustedPrice)
      if (flow.amountUSD.gt(availableValue)) {
        throw new BenchmarkWithdrawalError(flow.id, flow.amountUSD, availableValue)
      }
      withdrawals = withdrawals.plus(flow.amountUSD)
      units = units.minus(flow.amountUSD.div(adjustedPrice))
    }
  }

  // Real trades other than the commission-bearing linked BUY, plus every real dividend,
  // are deliberately absent from the pure counterfactual state transitions.
  void input.dividends

  const valuationObservation = selectObservation({
    mode: "VALUATION",
    requestedDate: input.asOf,
    observations,
    missingCode: "UNSUPPORTED_TOTAL_RETURN",
    symbol,
  })
  qualityIssues.push(...valuationObservation.qualityIssues)
  if (valuationObservation.status === "unavailable") {
    throw new BenchmarkDataUnavailableError(symbol, qualityIssues)
  }

  const valueUSD = storedMoney(units.times(valuationObservation.observation.adjustedCloseUSD))
  const netContributedUSD = storedMoney(deposits.minus(withdrawals))
  const gain = valueUSD.minus(netContributedUSD)

  return {
    symbol,
    displayName: input.displayName,
    method: "pure-adjusted-close",
    units,
    valueUSD,
    depositsUSD: storedMoney(deposits),
    withdrawalsUSD: storedMoney(withdrawals),
    netContributedUSD,
    commissionUSD: storedMoney(commissions),
    simpleReturn: netContributedUSD.isZero()
      ? new Decimal(0)
      : gain.div(netContributedUSD).times(100),
    effectiveDates,
    qualityIssues,
  }
}
