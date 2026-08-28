import { NextRequest, NextResponse } from "next/server"

import { serializeDecimals } from "@/domain/portfolio/money"
import {
  sanitizedObservationIssues,
  UnavailableObservationError,
} from "@/domain/portfolio/observation-error"
import { getUserFromRequest } from "@/lib/auth"
import { db } from "@/lib/db"
import { marketDateSchema } from "@/app/api/source-event-schemas"
import { ensureObservations } from "@/services/market-data/ensure-observations"
import {
  marketHistoryProvider,
  observationRefreshStore,
} from "@/services/market-data/runtime"
import { buildPerformanceSeries } from "@/services/portfolio/build-performance-series"
import { createPrismaPortfolioRepositories } from "@/services/portfolio/prisma-repositories"

export async function GET(request: NextRequest) {
  const user = await getUserFromRequest(request)
  if (!user) return NextResponse.json({ error: "Oturum açmanız gerekiyor." }, { status: 401 })

  const requestedAsOf = request.nextUrl.searchParams.get("asOf") ?? new Date().toISOString().slice(0, 10)
  const parsedAsOf = marketDateSchema.safeParse(requestedAsOf)
  const requestedFrom = request.nextUrl.searchParams.get("from")
  const parsedFrom = requestedFrom === null ? null : marketDateSchema.safeParse(requestedFrom)
  if (!parsedAsOf.success || (parsedFrom !== null && !parsedFrom.success)) {
    return NextResponse.json({ error: "from/asOf geçerli YYYY-MM-DD tarihleri olmalıdır." }, { status: 422 })
  }

  try {
    const repositories = createPrismaPortfolioRepositories(db)
    const [events, definitions] = await Promise.all([
      repositories.sourceEvents.listForUser(user.userId, parsedAsOf.data),
      repositories.benchmarks.listForUser(user.userId),
    ])
    const eventDates = [...events.capitalFlows, ...events.trades, ...events.dividends]
      .map((event) => event.marketDate)
      .sort()
    const fromDate = parsedFrom?.success ? parsedFrom.data : (eventDates[0] ?? parsedAsOf.data)
    if (fromDate > parsedAsOf.data) {
      return NextResponse.json({ error: "from tarihi asOf tarihinden sonra olamaz." }, { status: 422 })
    }
    const symbols = [...new Set([
      ...events.trades.map((event) => event.symbol),
      ...events.dividends.map((event) => event.symbol),
      ...definitions.map((definition) => definition.symbol),
    ].map((symbol) => symbol.trim().toUpperCase()).filter(Boolean))].sort()
    const refreshResult = await ensureObservations({
      provider: marketHistoryProvider,
      store: observationRefreshStore,
      symbols,
      fromDate,
      asOf: parsedAsOf.data,
    })
    const observationGroups = await Promise.all(symbols.map((symbol) => (
      repositories.marketData.listMarketObservations(symbol, fromDate, parsedAsOf.data)
    )))
    const zeroCacheSymbols = new Set(symbols.filter((_, index) => (
      observationGroups[index].length === 0
    )))
    const configuredSymbols = new Set(definitions.map((definition) => (
      definition.symbol.trim().toUpperCase()
    )))
    const benchmarkIssues = refreshResult.failures.flatMap((failure) => {
      const symbol = failure.subject.trim().toUpperCase()
      if (
        failure.kind !== "MARKET"
        || !configuredSymbols.has(symbol)
        || !zeroCacheSymbols.has(symbol)
      ) {
        return []
      }
      return [{
        code: failure.category === "EMPTY_RESPONSE"
          ? "UNSUPPORTED_TOTAL_RETURN" as const
          : "MISSING_PRICE" as const,
        message: `Market refresh failed for ${symbol}: ${failure.category}`,
        requestedDate: parsedAsOf.data,
        symbol,
      }]
    })
    const series = buildPerformanceSeries({
      fromDate,
      asOf: parsedAsOf.data,
      ...events,
      marketObservations: observationGroups.flat(),
      benchmarks: definitions.map(({ symbol, displayName }) => ({ symbol, displayName })),
      benchmarkIssues,
    })
    return NextResponse.json(serializeDecimals(series))
  } catch (error) {
    if (error instanceof UnavailableObservationError) {
      return NextResponse.json({
        error: "Gerekli piyasa verisi bulunamadı.",
        qualityIssues: sanitizedObservationIssues(error),
      }, { status: 422 })
    }
    console.error("[timeseries] analysis unavailable:", error)
    return NextResponse.json({ error: "Performans serisi oluşturulamadı." }, { status: 422 })
  }
}
