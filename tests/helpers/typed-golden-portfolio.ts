import { fxRate, money, price, quantity } from "@/domain/portfolio/money"
import type { CapitalFlow, DividendEvent, FxObservation, MarketObservation, Trade } from "@/domain/portfolio/types"
import { goldenPortfolio } from "../fixtures/golden-portfolio"

export function typedGoldenInput() {
  const capitalFlows: CapitalFlow[] = []
  const trades: Trade[] = []
  const dividends: DividendEvent[] = []

  for (const event of goldenPortfolio.events) {
    if (event.type === "CAPITAL_FLOW") {
      capitalFlows.push({
        eventType: "CAPITAL_FLOW",
        id: event.id,
        userId: goldenPortfolio.userId,
        kind: event.kind,
        marketDate: event.marketDate,
        amountUSD: money(event.amountUSD),
        sequence: event.sequence,
        ...("linkedTradeId" in event ? { linkedTradeId: event.linkedTradeId } : {}),
      })
    } else if (event.type === "TRADE") {
      trades.push({
        eventType: "TRADE",
        id: event.id,
        userId: goldenPortfolio.userId,
        kind: event.kind,
        symbol: event.symbol,
        marketDate: event.marketDate,
        priceUSD: price(event.priceUSD),
        quantity: quantity(event.quantity),
        commissionUSD: money(event.commissionUSD),
        sequence: event.sequence,
        ...("capitalFlowId" in event ? { capitalFlowId: event.capitalFlowId } : {}),
      })
    } else {
      dividends.push({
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
      })
    }
  }

  const marketObservations: MarketObservation[] = goldenPortfolio.marketObservations.map((observation) => ({
    symbol: observation.symbol,
    marketDate: observation.marketDate,
    closeUSD: price(observation.closeUSD),
    adjustedCloseUSD: price(observation.adjustedCloseUSD),
    source: observation.source,
    fetchedAt: observation.fetchedAt,
    freshness: observation.freshness,
  }))
  const fxObservations: FxObservation[] = goldenPortfolio.fxObservations.map((observation) => ({
    pair: observation.pair,
    marketDate: observation.marketDate,
    rate: fxRate(observation.rate),
    source: observation.source,
    fetchedAt: observation.fetchedAt,
    freshness: observation.freshness,
  }))

  return { capitalFlows, trades, dividends, marketObservations, fxObservations }
}
