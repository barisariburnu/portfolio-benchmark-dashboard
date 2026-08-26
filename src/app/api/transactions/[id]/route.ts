import { NextRequest, NextResponse } from "next/server"

import { serializeDecimals } from "@/domain/portfolio/money"
import { getUserFromRequest } from "@/lib/auth"
import { db } from "@/lib/db"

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
    { error: "Kesin finansal kayıtlar yerinde düzenlenmez; işlemi silip doğru idempotency anahtarıyla yeniden oluşturun." },
    { status: 405, headers: { Allow: "GET, DELETE" } },
  )
}

export async function DELETE(request: NextRequest, { params }: RouteContext) {
  const user = await getUserFromRequest(request)
  if (!user) return NextResponse.json({ error: "Oturum açmanız gerekiyor." }, { status: 401 })
  const { id } = await params
  const result = await findOwnedEvent(user.userId, id)
  if (!result) return NextResponse.json({ error: "İşlem bulunamadı." }, { status: 404 })

  await db.$transaction(async (tx) => {
    if (result.eventType === "DIVIDEND") {
      await tx.dividendEvent.delete({ where: { id: result.event.id } })
      return
    }
    if (result.eventType === "CAPITAL_FLOW") {
      if (result.event.trade) await tx.trade.delete({ where: { id: result.event.trade.id } })
      await tx.capitalFlow.delete({ where: { id: result.event.id } })
      return
    }
    const linkedFlowId = result.event.capitalFlowId
    await tx.trade.delete({ where: { id: result.event.id } })
    if (linkedFlowId) await tx.capitalFlow.delete({ where: { id: linkedFlowId } })
  })
  return NextResponse.json({ success: true, id })
}
