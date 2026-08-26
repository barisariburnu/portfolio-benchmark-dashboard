import { NextRequest, NextResponse } from "next/server"

import { serializeDecimals } from "@/domain/portfolio/money"
import { getUserFromRequest } from "@/lib/auth"
import { db } from "@/lib/db"
import { createPrismaPortfolioRepositories } from "@/services/portfolio/prisma-repositories"
import {
  createLinkedInvestment,
  IdempotencyConflictError,
} from "@/services/portfolio/source-event-commands"
import { linkedInvestmentRequestSchema } from "../source-event-schemas"

export async function GET(request: NextRequest) {
  const user = await getUserFromRequest(request)
  if (!user) return NextResponse.json({ error: "Oturum açmanız gerekiyor." }, { status: 401 })

  const events = await createPrismaPortfolioRepositories(db).sourceEvents.listForUser(
    user.userId,
    new Date().toISOString().slice(0, 10),
    { includeReversed: true },
  )
  return NextResponse.json(serializeDecimals([
    ...events.capitalFlows,
    ...events.trades,
    ...events.dividends,
  ].sort((left, right) => (
    right.marketDate.localeCompare(left.marketDate)
    || right.sequence - left.sequence
    || right.id.localeCompare(left.id)
  ))))
}

export async function POST(request: NextRequest) {
  const user = await getUserFromRequest(request)
  if (!user) return NextResponse.json({ error: "Oturum açmanız gerekiyor." }, { status: 401 })

  const parsed = linkedInvestmentRequestSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: "Geçersiz yatırım işlemi.", issues: parsed.error.issues }, { status: 422 })
  }

  try {
    const result = await createLinkedInvestment({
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
    if (error instanceof RangeError) {
      return NextResponse.json({ error: error.message }, { status: 422 })
    }
    console.error("[transactions] POST error:", error)
    return NextResponse.json({ error: "Yatırım işlemi kaydedilemedi." }, { status: 500 })
  }
}
