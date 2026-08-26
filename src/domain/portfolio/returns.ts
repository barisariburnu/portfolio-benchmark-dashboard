import Decimal from "decimal.js"

import type { MarketDate, ReturnMetric } from "./types"

export interface XirrCashFlow {
  marketDate: MarketDate
  amountUSD: Decimal.Value
}

export interface TwrSubperiod {
  openingValueUSD: Decimal.Value
  externalFlowAtStartUSD: Decimal.Value
  closingValueUSD: Decimal.Value
}

function marketDateToDayNumber(marketDate: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(marketDate)
  if (!match) throw new TypeError(`Invalid market date: ${marketDate}`)

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const milliseconds = Date.UTC(year, month - 1, day)
  const parsed = new Date(milliseconds)
  if (
    parsed.getUTCFullYear() !== year
    || parsed.getUTCMonth() !== month - 1
    || parsed.getUTCDate() !== day
  ) {
    throw new TypeError(`Invalid market date: ${marketDate}`)
  }
  return Math.floor(milliseconds / 86_400_000)
}

function hasOppositeSigns(left: Decimal, right: Decimal): boolean {
  return left.isZero() || right.isZero() || left.isNegative() !== right.isNegative()
}

export function calculateXirr(cashFlows: readonly XirrCashFlow[]): ReturnMetric {
  const normalized = cashFlows
    .map((flow) => ({
      day: marketDateToDayNumber(flow.marketDate),
      amount: new Decimal(flow.amountUSD),
    }))
    .sort((left, right) => left.day - right.day)

  if (normalized.length < 2) {
    return { status: "unavailable", reason: "XIRR requires at least two dated cash flows" }
  }
  if (normalized.some((flow) => !flow.amount.isFinite())) {
    return { status: "unavailable", reason: "XIRR cash flows must be finite" }
  }
  if (!normalized.some((flow) => flow.amount.isNegative()) || !normalized.some((flow) => flow.amount.isPositive())) {
    return { status: "unavailable", reason: "XIRR requires at least one negative and one positive cash flow" }
  }

  const firstDay = normalized[0].day
  const npv = (rate: Decimal): Decimal => {
    const base = rate.plus(1)
    return normalized.reduce((total, flow) => {
      const years = new Decimal(flow.day - firstDay).div(365)
      return total.plus(flow.amount.div(base.pow(years)))
    }, new Decimal(0))
  }

  let lower = new Decimal("-0.9999999999")
  let upper = new Decimal(1)
  let lowerValue = npv(lower)
  let upperValue = npv(upper)

  while (!hasOppositeSigns(lowerValue, upperValue) && upper.lt(1_000_000)) {
    upper = upper.times(2).plus(1)
    upperValue = npv(upper)
  }

  if (!hasOppositeSigns(lowerValue, upperValue)) {
    return { status: "unavailable", reason: "XIRR could not bracket a unique return root" }
  }

  let midpoint = lower.plus(upper).div(2)
  for (let iteration = 0; iteration < 256; iteration += 1) {
    midpoint = lower.plus(upper).div(2)
    const midpointValue = npv(midpoint)

    if (midpointValue.abs().lte("1e-24") || upper.minus(lower).abs().lte("1e-20")) {
      return { status: "available", value: midpoint.times(100) }
    }

    if (hasOppositeSigns(lowerValue, midpointValue)) {
      upper = midpoint
      upperValue = midpointValue
    } else {
      lower = midpoint
      lowerValue = midpointValue
    }
  }

  const residual = npv(midpoint).abs()
  if (residual.gt("1e-12")) {
    return { status: "unavailable", reason: "XIRR did not converge within the declared tolerance" }
  }
  return { status: "available", value: midpoint.times(100) }
}

export function calculateTwr(subperiods: readonly TwrSubperiod[]): ReturnMetric {
  if (subperiods.length === 0) {
    return { status: "unavailable", reason: "TWR requires at least one valuation subperiod" }
  }

  let growthFactor = new Decimal(1)
  for (const [index, period] of subperiods.entries()) {
    const opening = new Decimal(period.openingValueUSD)
    const externalFlow = new Decimal(period.externalFlowAtStartUSD)
    const closing = new Decimal(period.closingValueUSD)
    const investedOpening = opening.plus(externalFlow)

    if (![opening, externalFlow, closing].every((value) => value.isFinite())) {
      return { status: "unavailable", reason: `TWR subperiod ${index + 1} contains a non-finite value` }
    }
    if (!investedOpening.isPositive() || investedOpening.isZero()) {
      return {
        status: "unavailable",
        reason: `TWR subperiod ${index + 1} has a non-positive invested opening value`,
      }
    }
    if (closing.isNegative()) {
      return { status: "unavailable", reason: `TWR subperiod ${index + 1} has a negative closing value` }
    }

    growthFactor = growthFactor.times(closing.div(investedOpening))
  }

  return { status: "available", value: growthFactor.minus(1).times(100) }
}
