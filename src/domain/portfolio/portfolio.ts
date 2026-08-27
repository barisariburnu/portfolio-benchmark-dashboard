import Decimal from "decimal.js"

import { buildLotLedger } from "./lots"
import { FINANCIAL_SCALE, price, quantity, storedMoney, storedPrice } from "./money"
import { UnavailableObservationError } from "./observation-error"
import { selectObservation, type QualityIssue } from "./quality"
import type {
  CapitalFlow,
  DividendEvent,
  FxObservation,
  MarketDate,
  MarketObservation,
  Position,
  Trade,
} from "./types"

export class InsufficientCashError extends RangeError {
  readonly eventId: string
  readonly requiredUSD: string
  readonly availableUSD: string

  constructor(eventId: string, requiredUSD: Decimal.Value, availableUSD: Decimal.Value) {
    const required = new Decimal(requiredUSD).toFixed()
    const available = new Decimal(availableUSD).toFixed()
    super(`Event ${eventId} requires ${required} USD; only ${available} USD is available`)
    this.name = "InsufficientCashError"
    this.eventId = eventId
    this.requiredUSD = required
    this.availableUSD = available
  }
}

export interface CalculateRealPortfolioInput {
  asOf: MarketDate
  capitalFlows: readonly CapitalFlow[]
  trades: readonly Trade[]
  dividends: readonly DividendEvent[]
  marketObservations: readonly MarketObservation[]
  fxObservations: readonly FxObservation[]
}

export interface RealPortfolioValuation {
  asOf: MarketDate
  depositsUSD: ReturnType<typeof storedMoney>
  withdrawalsUSD: ReturnType<typeof storedMoney>
  netContributedUSD: ReturnType<typeof storedMoney>
  commissionUSD: ReturnType<typeof storedMoney>
  cashUSD: ReturnType<typeof storedMoney>
  positions: Position[]
  valueUSD: ReturnType<typeof storedMoney>
  gainUSD: ReturnType<typeof storedMoney>
  simpleReturnUSD: Decimal
  netContributedTRY?: ReturnType<typeof storedMoney>
  valueTRY?: ReturnType<typeof storedMoney>
  gainTRY?: ReturnType<typeof storedMoney>
  simpleReturnTRY?: Decimal
  qualityIssues: QualityIssue[]
}

type OrderedEvent = CapitalFlow | Trade | DividendEvent

const cashToleranceUSD = new Decimal(1)
  .div(new Decimal(10).pow(FINANCIAL_SCALE.money))
  .div(2)

function debitCash(available: Decimal, required: Decimal, eventId: string): Decimal {
  const remaining = available.minus(required)
  if (remaining.isNegative() && remaining.abs().gte(cashToleranceUSD)) {
    throw new InsufficientCashError(eventId, required, available)
  }
  return remaining.abs().lt(cashToleranceUSD) ? new Decimal(0) : remaining
}

function compareEvents(left: OrderedEvent, right: OrderedEvent): number {
  return left.marketDate.localeCompare(right.marketDate)
    || left.sequence - right.sequence
    || left.id.localeCompare(right.id)
}

function percentage(gain: Decimal, basis: Decimal): Decimal {
  if (basis.isZero()) return new Decimal(0)
  return gain.div(basis).times(100)
}

function isPricedObservation(
  observation: MarketObservation,
): observation is MarketObservation & { closeUSD: NonNullable<MarketObservation["closeUSD"]> } {
  return observation.closeUSD !== undefined
}

export function calculateRealPortfolio(input: CalculateRealPortfolioInput): RealPortfolioValuation {
  const events = [...input.capitalFlows, ...input.trades, ...input.dividends]
    .filter((event) => event.marketDate <= input.asOf)
    .sort(compareEvents)
  const qualityIssues: QualityIssue[] = []
  let deposits = new Decimal(0)
  let withdrawals = new Decimal(0)
  let commissions = new Decimal(0)
  let cash = new Decimal(0)

  for (const event of events) {
    if (event.eventType === "CAPITAL_FLOW") {
      if (event.kind === "DEPOSIT") {
        deposits = deposits.plus(event.amountUSD)
        cash = cash.plus(event.amountUSD)
      } else {
        withdrawals = withdrawals.plus(event.amountUSD)
        cash = debitCash(cash, event.amountUSD, event.id)
      }
      continue
    }

    if (event.eventType === "TRADE") {
      const notional = event.priceUSD.times(event.quantity)
      commissions = commissions.plus(event.commissionUSD)

      if (event.kind === "BUY") {
        const cashUse = notional.plus(event.commissionUSD)
        cash = debitCash(cash, cashUse, event.id)
      } else {
        cash = cash.plus(notional.minus(event.commissionUSD))
      }
      continue
    }

    if (event.kind === "CASH") {
      cash = cash.plus(event.netUSD)
    }
  }

  const lotLedger = buildLotLedger([
    ...input.trades.filter((event) => event.marketDate <= input.asOf),
    ...input.dividends.filter((event) => event.marketDate <= input.asOf),
  ])
  const symbols = [...new Set(lotLedger.openLots.map((lot) => lot.symbol))].sort()
  const positions: Position[] = []

  for (const symbol of symbols) {
    const lots = lotLedger.openLots.filter((lot) => lot.symbol === symbol)
    const selected = selectObservation({
      mode: "VALUATION",
      requestedDate: input.asOf,
      observations: input.marketObservations.filter(
        (observation): observation is MarketObservation & { closeUSD: NonNullable<MarketObservation["closeUSD"]> } => (
          observation.symbol === symbol && isPricedObservation(observation)
        ),
      ),
      missingCode: "MISSING_PRICE",
      symbol,
    })

    qualityIssues.push(...selected.qualityIssues)
    if (selected.status === "unavailable") {
      throw new UnavailableObservationError(selected.qualityIssues)
    }

    const totalQuantity = lots.reduce(
      (total, lot) => total.plus(lot.remainingQuantity),
      new Decimal(0),
    )
    const costBasis = lots.reduce(
      (total, lot) => total.plus(lot.remainingQuantity.times(lot.unitCostUSD)),
      new Decimal(0),
    )
    const currentPrice = price(selected.observation.closeUSD)
    const positionValue = storedMoney(totalQuantity.times(currentPrice))
    const storedCostBasis = storedMoney(costBasis)
    const positionGain = storedMoney(positionValue.minus(storedCostBasis))
    positions.push({
      symbol,
      quantity: quantity(totalQuantity),
      averageCostUSD: storedPrice(costBasis.div(totalQuantity)),
      costBasisUSD: storedCostBasis,
      currentPriceUSD: currentPrice,
      valueUSD: positionValue,
      gainUSD: positionGain,
      simpleReturn: percentage(positionGain, storedCostBasis),
      allocation: new Decimal(0),
      lots,
    })
  }

  const positionValue = positions.reduce(
    (total, position) => total.plus(position.valueUSD),
    new Decimal(0),
  )
  const allocatedPositions = positions.map((position) => ({
    ...position,
    allocation: positionValue.isZero() ? new Decimal(0) : position.valueUSD.div(positionValue).times(100),
  }))
  const valueUSD = storedMoney(positionValue.plus(cash))
  const netContributedUSD = storedMoney(deposits.minus(withdrawals))
  const gainUSD = storedMoney(valueUSD.minus(netContributedUSD))

  let netContributedTRYValue = new Decimal(0)
  for (const flow of input.capitalFlows.filter((event) => event.marketDate <= input.asOf)) {
    const selected = selectObservation({
      mode: "EVENT",
      requestedDate: flow.marketDate,
      observations: input.fxObservations,
      missingCode: "MISSING_FX",
      pair: "USDTRY",
    })
    qualityIssues.push(...selected.qualityIssues)

    if (selected.status === "unavailable") {
      throw new UnavailableObservationError(selected.qualityIssues)
    }

    const translated = flow.amountUSD.times(selected.observation.rate)
    netContributedTRYValue = flow.kind === "DEPOSIT"
      ? netContributedTRYValue.plus(translated)
      : netContributedTRYValue.minus(translated)
  }

  const currentFx = selectObservation({
    mode: "VALUATION",
    requestedDate: input.asOf,
    observations: input.fxObservations,
    missingCode: "MISSING_FX",
    pair: "USDTRY",
  })
  qualityIssues.push(...currentFx.qualityIssues)
  if (currentFx.status === "unavailable") {
    throw new UnavailableObservationError(currentFx.qualityIssues)
  }

  const netContributedTRY = storedMoney(netContributedTRYValue)
  const valueTRY = storedMoney(valueUSD.times(currentFx.observation.rate))
  const gainTRY = netContributedTRY && valueTRY
    ? storedMoney(valueTRY.minus(netContributedTRY))
    : undefined
  const translatedPositions = allocatedPositions.map((position) => ({
    ...position,
    valueTRY: storedMoney(position.valueUSD.times(currentFx.observation.rate)),
  }))

  return {
    asOf: input.asOf,
    depositsUSD: storedMoney(deposits),
    withdrawalsUSD: storedMoney(withdrawals),
    netContributedUSD,
    commissionUSD: storedMoney(commissions),
    cashUSD: storedMoney(cash),
    positions: translatedPositions,
    valueUSD,
    gainUSD,
    simpleReturnUSD: percentage(gainUSD, netContributedUSD),
    netContributedTRY,
    valueTRY,
    gainTRY,
    simpleReturnTRY: gainTRY && netContributedTRY
      ? percentage(gainTRY, netContributedTRY)
      : undefined,
    qualityIssues,
  }
}
