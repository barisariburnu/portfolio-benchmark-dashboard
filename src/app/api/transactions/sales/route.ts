import { NextRequest, NextResponse } from "next/server"

import { serializeDecimals } from "@/domain/portfolio/money"
import { getUserFromRequest } from "@/lib/auth"
import { db } from "@/lib/db"
import {
  createSale,
  IdempotencyConflictError,
  InsufficientQuantityError,
} from "@/services/portfolio/source-event-commands"
import { saleRequestSchema } from "../../source-event-schemas"

export async function POST(request: NextRequest) {
  const user = await getUserFromRequest(request)
  if (!user) return NextResponse.json({ error: "Oturum açmanız gerekiyor." }, { status: 401 })
  const parsed = saleRequestSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: "Geçersiz satış işlemi.", issues: parsed.error.issues }, { status: 422 })
  }
  try {
    const result = await createSale({
      client: db,
      userId: user.userId,
      ...parsed.data,
      symbol: parsed.data.symbol.toUpperCase(),
    })
    return NextResponse.json(serializeDecimals(result), { status: result.created ? 201 : 200 })
  } catch (error) {
    if (error instanceof IdempotencyConflictError) return NextResponse.json({ error: error.message }, { status: 409 })
    if (error instanceof InsufficientQuantityError || error instanceof RangeError) {
      return NextResponse.json({ error: error.message }, { status: 422 })
    }
    console.error("[transactions/sales] POST error:", error)
    return NextResponse.json({ error: "Satış işlemi kaydedilemedi." }, { status: 500 })
  }
}
