import { NextRequest, NextResponse } from "next/server"

import { serializeDecimals } from "@/domain/portfolio/money"
import {
  sanitizedObservationIssues,
  UnavailableObservationError,
} from "@/domain/portfolio/observation-error"
import type { MarketDate } from "@/domain/portfolio/types"
import { getUserFromRequest } from "@/lib/auth"
import { db } from "@/lib/db"
import { ensureObservations } from "@/services/market-data/ensure-observations"
import {
  marketHistoryProvider,
  observationRefreshStore,
} from "@/services/market-data/runtime"
import { buildPortfolioAnalysis } from "@/services/portfolio/build-portfolio-analysis"
import { createPrismaPortfolioRepositories } from "@/services/portfolio/prisma-repositories"

function parseMarketDate(value: string): MarketDate | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const date = new Date(`${value}T00:00:00.000Z`)
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? null : value
}

export async function GET(request: NextRequest) {
  const user = await getUserFromRequest(request)
  if (!user) {
    return NextResponse.json({ error: "Oturum açmanız gerekiyor." }, { status: 401 })
  }

  const requestedAsOf = request.nextUrl.searchParams.get("asOf") ?? new Date().toISOString().slice(0, 10)
  const asOf = parseMarketDate(requestedAsOf)
  if (!asOf) {
    return NextResponse.json({ error: "asOf geçerli bir YYYY-MM-DD tarihi olmalıdır." }, { status: 422 })
  }

  try {
    const result = await buildPortfolioAnalysis({
      userId: user.userId,
      asOf,
      repositories: createPrismaPortfolioRepositories(db),
      hydrateObservations: ({ symbols, fromDate, asOf: hydrationAsOf }) => ensureObservations({
        provider: marketHistoryProvider,
        store: observationRefreshStore,
        symbols,
        fromDate,
        asOf: hydrationAsOf,
      }),
    })
    return NextResponse.json(serializeDecimals(result))
  } catch (error) {
    if (error instanceof UnavailableObservationError) {
      return NextResponse.json({
        error: "Gerekli piyasa veya kur verisi bulunamadı.",
        qualityIssues: sanitizedObservationIssues(error),
      }, { status: 422 })
    }
    console.error("[portfolio] analysis unavailable:", error)
    return NextResponse.json(
      { error: "Gerekli piyasa veya kur verileriyle portföy hesaplanamadı." },
      { status: 422 },
    )
  }
}
