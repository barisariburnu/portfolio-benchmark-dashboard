import type { PrismaClient } from "@prisma/client"

import { storedFxRate, storedMoney, storedPrice, storedQuantity } from "../../domain/portfolio/money"
import type {
  BenchmarkDefinition,
  CapitalFlow,
  DividendEvent,
  FxObservation,
  MarketDate,
  MarketObservation,
  Trade,
} from "../../domain/portfolio/types"
import type { PortfolioRepositories } from "./repositories"

function toDate(value: MarketDate): Date {
  return new Date(`${value}T00:00:00.000Z`)
}

function marketDate(value: Date): MarketDate {
  return value.toISOString().slice(0, 10)
}

function optionalText(value: string | null): { notes?: string } {
  return value === null ? {} : { notes: value }
}

function reversal(value: { reversedAt: Date | null; reversalReason: string | null }) {
  return {
    ...(value.reversedAt ? { reversedAt: value.reversedAt.toISOString() } : {}),
    ...(value.reversalReason ? { reversalReason: value.reversalReason } : {}),
  }
}

export function createPrismaPortfolioRepositories(client: PrismaClient): PortfolioRepositories {
  return {
    sourceEvents: {
      async listForUser(userId, throughDate, options) {
        const through = toDate(throughDate)
        const reversalFilter = options?.includeReversed ? {} : { reversedAt: null }
        const [capitalFlows, trades, dividends] = await Promise.all([
          client.capitalFlow.findMany({
            where: { userId, marketDate: { lte: through }, ...reversalFilter },
            include: { trade: { select: { id: true } } },
            orderBy: [{ marketDate: "asc" }, { sequence: "asc" }, { id: "asc" }],
          }),
          client.trade.findMany({
            where: { userId, marketDate: { lte: through }, ...reversalFilter },
            orderBy: [{ marketDate: "asc" }, { sequence: "asc" }, { id: "asc" }],
          }),
          client.dividendEvent.findMany({
            where: { userId, marketDate: { lte: through }, ...reversalFilter },
            orderBy: [{ marketDate: "asc" }, { sequence: "asc" }, { id: "asc" }],
          }),
        ])

        return {
          capitalFlows: capitalFlows.map((flow): CapitalFlow => ({
            eventType: "CAPITAL_FLOW",
            id: flow.id,
            userId: flow.userId,
            kind: flow.kind,
            marketDate: marketDate(flow.marketDate),
            amountUSD: storedMoney(flow.amountUSD.toString()),
            sequence: flow.sequence,
            ...(flow.trade ? { linkedTradeId: flow.trade.id } : {}),
            ...optionalText(flow.notes),
            createdAt: flow.createdAt.toISOString(),
            updatedAt: flow.updatedAt.toISOString(),
            ...reversal(flow),
          })),
          trades: trades.map((trade): Trade => ({
            eventType: "TRADE",
            id: trade.id,
            userId: trade.userId,
            kind: trade.kind,
            symbol: trade.symbol.trim().toUpperCase(),
            marketDate: marketDate(trade.marketDate),
            priceUSD: storedPrice(trade.priceUSD.toString()),
            quantity: storedQuantity(trade.quantity.toString()),
            commissionUSD: storedMoney(trade.commissionUSD.toString()),
            sequence: trade.sequence,
            ...(trade.capitalFlowId ? { capitalFlowId: trade.capitalFlowId } : {}),
            ...optionalText(trade.notes),
            createdAt: trade.createdAt.toISOString(),
            updatedAt: trade.updatedAt.toISOString(),
            ...reversal(trade),
          })),
          dividends: dividends.map((dividend): DividendEvent => ({
            eventType: "DIVIDEND",
            id: dividend.id,
            userId: dividend.userId,
            kind: dividend.kind,
            symbol: dividend.symbol.trim().toUpperCase(),
            marketDate: marketDate(dividend.marketDate),
            ...(dividend.grossUSD === null ? {} : { grossUSD: storedMoney(dividend.grossUSD.toString()) }),
            ...(dividend.withholdingUSD === null ? {} : { withholdingUSD: storedMoney(dividend.withholdingUSD.toString()) }),
            netUSD: storedMoney(dividend.netUSD.toString()),
            ...(dividend.reinvestmentPriceUSD === null
              ? {}
              : { reinvestmentPriceUSD: storedPrice(dividend.reinvestmentPriceUSD.toString()) }),
            ...(dividend.reinvestedQuantity === null
              ? {}
              : { reinvestedQuantity: storedQuantity(dividend.reinvestedQuantity.toString()) }),
            sequence: dividend.sequence,
            ...optionalText(dividend.notes),
            createdAt: dividend.createdAt.toISOString(),
            updatedAt: dividend.updatedAt.toISOString(),
            ...reversal(dividend),
          })),
        }
      },
    },
    marketData: {
      async listMarketObservations(symbol, fromDate, throughDate) {
        const rows = await client.marketObservation.findMany({
          where: {
            symbol: symbol.trim().toUpperCase(),
            marketDate: { gte: toDate(fromDate), lte: toDate(throughDate) },
          },
          orderBy: [{ marketDate: "asc" }, { fetchedAt: "asc" }],
        })
        return rows.map((row): MarketObservation => ({
          symbol: row.symbol.trim().toUpperCase(),
          marketDate: marketDate(row.marketDate),
          ...(row.closeUSD === null ? {} : { closeUSD: storedPrice(row.closeUSD.toString()) }),
          ...(row.adjustedCloseUSD === null ? {} : { adjustedCloseUSD: storedPrice(row.adjustedCloseUSD.toString()) }),
          source: row.source,
          freshness: row.freshness,
          fetchedAt: row.fetchedAt.toISOString(),
        }))
      },
      async listFxObservations(pair, fromDate, throughDate) {
        const rows = await client.fxObservation.findMany({
          where: { pair, marketDate: { gte: toDate(fromDate), lte: toDate(throughDate) } },
          orderBy: [{ marketDate: "asc" }, { fetchedAt: "asc" }],
        })
        return rows.map((row): FxObservation => ({
          pair: "USDTRY",
          marketDate: marketDate(row.marketDate),
          rate: storedFxRate(row.rate.toString()),
          source: row.source,
          freshness: row.freshness,
          fetchedAt: row.fetchedAt.toISOString(),
        }))
      },
    },
    benchmarks: {
      async listForUser(userId) {
        const rows = await client.benchmarkDefinition.findMany({
          where: { userId },
          orderBy: [{ sortOrder: "asc" }, { symbol: "asc" }],
        })
        return rows.map((row): BenchmarkDefinition => {
          if (row.methodologyVersion !== "pure-adjusted-close") {
            throw new Error(`Unsupported benchmark methodology: ${row.methodologyVersion}`)
          }
          return {
            id: row.id,
            userId: row.userId,
            symbol: row.symbol.trim().toUpperCase(),
            displayName: row.displayName,
            sortOrder: row.sortOrder,
            methodologyVersion: "pure-adjusted-close",
          }
        })
      },
    },
  }
}
