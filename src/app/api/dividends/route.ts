import { NextRequest, NextResponse } from "next/server"

import { summarizeDividends } from "@/domain/portfolio/dividends"
import { serializeDecimals } from "@/domain/portfolio/money"
import { getUserFromRequest } from "@/lib/auth"
import { db } from "@/lib/db"
import { createPrismaPortfolioRepositories } from "@/services/portfolio/prisma-repositories"
import { createDividend, IdempotencyConflictError } from "@/services/portfolio/source-event-commands"
import { dividendRequestSchema, marketDateSchema } from "../source-event-schemas"

export async function GET(request: NextRequest) {
  const user = await getUserFromRequest(request)
  if (!user) return NextResponse.json({ error: "Oturum açmanız gerekiyor." }, { status: 401 })
  const requestedAsOf = request.nextUrl.searchParams.get("asOf") ?? new Date().toISOString().slice(0, 10)
  const parsedDate = marketDateSchema.safeParse(requestedAsOf)
  if (!parsedDate.success) return NextResponse.json({ error: "Geçersiz asOf tarihi." }, { status: 422 })
  const fromParam = request.nextUrl.searchParams.get("from")
  const toParam = request.nextUrl.searchParams.get("to")
  const parsedFrom = fromParam ? marketDateSchema.safeParse(fromParam) : undefined
  const parsedTo = toParam ? marketDateSchema.safeParse(toParam) : undefined
  if (parsedFrom && !parsedFrom.success) return NextResponse.json({ error: "Geçersiz başlangıç tarihi." }, { status: 422 })
  if (parsedTo && !parsedTo.success) return NextResponse.json({ error: "Geçersiz bitiş tarihi." }, { status: 422 })
  if (parsedFrom?.success && parsedTo?.success && parsedFrom.data > parsedTo.data) {
    return NextResponse.json({ error: "Başlangıç tarihi bitiş tarihinden sonra olamaz." }, { status: 422 })
  }
  const symbol = request.nextUrl.searchParams.get("symbol")?.trim().toUpperCase()
  if (symbol && !/^[A-Z0-9.^-]{1,20}$/.test(symbol)) {
    return NextResponse.json({ error: "Geçersiz sembol filtresi." }, { status: 422 })
  }
  const kind = request.nextUrl.searchParams.get("kind")
  if (kind && kind !== "DRIP" && kind !== "CASH") {
    return NextResponse.json({ error: "Geçersiz temettü türü." }, { status: 422 })
  }

  const repositories = createPrismaPortfolioRepositories(db)
  const events = await repositories.sourceEvents.listForUser(user.userId, parsedDate.data)
  const dividends = events.dividends.filter((event) => (
    (!parsedFrom?.success || event.marketDate >= parsedFrom.data)
    && (!parsedTo?.success || event.marketDate <= parsedTo.data)
    && (!symbol || event.symbol === symbol)
    && (!kind || event.kind === kind)
  ))
  const firstDate = dividends.map((event) => event.marketDate).sort()[0] ?? parsedDate.data
  const fxObservations = await repositories.marketData.listFxObservations("USDTRY", firstDate, parsedDate.data)
  const summary = summarizeDividends({
    asOf: parsedDate.data,
    dividends,
    fxObservations,
  })
  return NextResponse.json(serializeDecimals(summary))
}

export async function POST(request: NextRequest) {
  const user = await getUserFromRequest(request)
  if (!user) return NextResponse.json({ error: "Oturum açmanız gerekiyor." }, { status: 401 })
  const parsed = dividendRequestSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: "Geçersiz temettü işlemi.", issues: parsed.error.issues }, { status: 422 })
  }
  try {
    const result = await createDividend({
      client: db,
      userId: user.userId,
      ...parsed.data,
      symbol: parsed.data.symbol.toUpperCase(),
    })
    return NextResponse.json(serializeDecimals(result), { status: result.created ? 201 : 200 })
  } catch (error) {
    if (error instanceof IdempotencyConflictError) {
      return NextResponse.json({ error: error.message }, { status: 409 })
    }
    if (error instanceof RangeError) return NextResponse.json({ error: error.message }, { status: 422 })
    console.error("[dividends] POST error:", error)
    return NextResponse.json({ error: "Temettü kaydedilemedi." }, { status: 500 })
  }
}
