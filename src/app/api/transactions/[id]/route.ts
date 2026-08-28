import { NextRequest, NextResponse } from "next/server"

import { serializeDecimals } from "@/domain/portfolio/money"
import { getUserFromRequest } from "@/lib/auth"
import { db } from "@/lib/db"
import { ReversalConflictError, reverseSourceEvent, SourceEventNotFoundError } from "@/services/portfolio/source-event-commands"
import { reversalRequestSchema } from "../../source-event-schemas"

type RouteContext = { params: Promise<{ id: string }> }

async function findOwnedEvent(userId: string, id: string) {
  const [capitalFlow, trade, dividend] = await Promise.all([
    db.capitalFlow.findFirst({ where: { id, userId }, include: { trade: true } }),
    db.trade.findFirst({ where: { id, userId }, include: { capitalFlow: true } }),
    db.dividendEvent.findFirst({ where: { id, userId } }),
  ])
  if (capitalFlow) return { eventType: "CAPITAL_FLOW" as const, event: capitalFlow }
  if (trade) return { eventType: "TRADE" as const, event: trade }
  if (dividend) return { eventType: "DIVIDEND" as const, event: dividend }
  return null
}

export async function GET(request: NextRequest, { params }: RouteContext) {
  const user = await getUserFromRequest(request)
  if (!user) return NextResponse.json({ error: "Oturum açmanız gerekiyor." }, { status: 401 })
  const { id } = await params
  const result = await findOwnedEvent(user.userId, id)
  if (!result) return NextResponse.json({ error: "İşlem bulunamadı." }, { status: 404 })
  return NextResponse.json(serializeDecimals(result))
}

export async function PUT(request: NextRequest) {
  const user = await getUserFromRequest(request)
  if (!user) return NextResponse.json({ error: "Oturum açmanız gerekiyor." }, { status: 401 })
  return NextResponse.json(
    { error: "Kesin finansal kayıtlar yerinde düzenlenmez; hatalı kaydı iptal edip doğru kayıtla değiştirin." },
    { status: 405, headers: { Allow: "GET, DELETE" } },
  )
}

export async function DELETE(request: NextRequest, { params }: RouteContext) {
  const user = await getUserFromRequest(request)
  if (!user) return NextResponse.json({ error: "Oturum açmanız gerekiyor." }, { status: 401 })
  const { id } = await params
  const parsed = reversalRequestSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: "İptal nedeni gereklidir.", issues: parsed.error.issues }, { status: 422 })
  try {
    const result = await reverseSourceEvent({
      client: db, userId: user.userId, eventId: id, reason: parsed.data.reason,
    })
    return NextResponse.json({ success: true, ...result })
  } catch (error) {
    if (error instanceof SourceEventNotFoundError) return NextResponse.json({ error: "İşlem bulunamadı." }, { status: 404 })
    if (error instanceof ReversalConflictError) return NextResponse.json({ error: "Bu işlem, sonraki kayıtları geçersiz kılacağı için iptal edilemez." }, { status: 422 })
    if (error instanceof RangeError) return NextResponse.json({ error: "İptal nedeni 3 ile 1000 karakter arasında olmalıdır." }, { status: 422 })
    console.error("[transactions/:id] DELETE error:", error)
    return NextResponse.json({ error: "İşlem iptal edilemedi." }, { status: 500 })
  }
}
