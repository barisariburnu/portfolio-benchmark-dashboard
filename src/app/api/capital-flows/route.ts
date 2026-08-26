import { NextRequest, NextResponse } from "next/server"

import { serializeDecimals } from "@/domain/portfolio/money"
import { getUserFromRequest } from "@/lib/auth"
import { db } from "@/lib/db"
import {
  createCapitalFlow,
  IdempotencyConflictError,
  InsufficientCashError,
} from "@/services/portfolio/source-event-commands"
import { capitalFlowRequestSchema } from "../source-event-schemas"

export async function POST(request: NextRequest) {
  const user = await getUserFromRequest(request)
  if (!user) return NextResponse.json({ error: "Oturum açmanız gerekiyor." }, { status: 401 })

  const parsed = capitalFlowRequestSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: "Geçersiz nakit akışı.", issues: parsed.error.issues }, { status: 422 })
  }

  try {
    const result = await createCapitalFlow({ client: db, userId: user.userId, ...parsed.data })
    return NextResponse.json(serializeDecimals(result), { status: result.created ? 201 : 200 })
  } catch (error) {
    if (error instanceof IdempotencyConflictError) {
      return NextResponse.json({ error: error.message }, { status: 409 })
    }
    if (error instanceof InsufficientCashError || error instanceof RangeError) {
      return NextResponse.json({ error: error.message }, { status: 422 })
    }
    console.error("[capital-flows] POST error:", error)
    return NextResponse.json({ error: "Nakit akışı kaydedilemedi." }, { status: 500 })
  }
}
