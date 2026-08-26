import { NextRequest, NextResponse } from "next/server"

import { db } from "@/lib/db"
import { getEnvironment } from "@/lib/env"
import { hashPassword } from "@/services/auth/password"
import { getCookieName, sessionCookieOptions, signToken } from "@/services/auth/session"
import { isSameOriginJsonRequest } from "@/services/auth/request-security"

export async function POST(request: NextRequest) {
  try {
    if (!getEnvironment().allowRegistration) {
      return NextResponse.json({ error: "Kayıt özelliği kullanılamıyor." }, { status: 404 })
    }
    if (!isSameOriginJsonRequest(request)) {
      return NextResponse.json({ error: "İstek kaynağı veya içerik türü geçersiz." }, { status: 403 })
    }

    const body = await request.json() as {
      username?: unknown
      password?: unknown
      displayName?: unknown
    }
    if (typeof body.username !== "string" || typeof body.password !== "string") {
      return NextResponse.json({ error: "Kullanıcı adı ve şifre gereklidir." }, { status: 400 })
    }
    const username = body.username.normalize("NFKC").trim().toLocaleLowerCase("en-US")
    if (username.length < 3 || username.length > 30 || !/^[a-z0-9_çğıöşü]+$/.test(username)) {
      return NextResponse.json({ error: "Geçerli bir kullanıcı adı girin." }, { status: 400 })
    }
    if (body.password.length < 6 || body.password.length > 100) {
      return NextResponse.json({ error: "Şifre 6 ile 100 karakter arasında olmalıdır." }, { status: 400 })
    }
    const displayName = typeof body.displayName === "string" ? body.displayName.trim() : ""
    if (displayName.length > 50) {
      return NextResponse.json({ error: "Görünen ad en fazla 50 karakter olabilir." }, { status: 400 })
    }

    const existing = await db.user.findUnique({ where: { username }, select: { id: true } })
    if (existing) {
      return NextResponse.json({ error: "Bu kullanıcı adı zaten kullanılıyor." }, { status: 409 })
    }

    const user = await db.user.create({
      data: {
        username,
        passwordHash: await hashPassword(body.password),
        passwordScheme: "ARGON2ID",
        displayName: displayName || null,
      },
      select: { id: true, username: true, displayName: true, createdAt: true, sessionVersion: true },
    })
    const token = await signToken({
      userId: user.id,
      username: user.username,
      sessionVersion: user.sessionVersion,
    })
    const response = NextResponse.json(user, { status: 201 })
    response.cookies.set(getCookieName(), token, sessionCookieOptions())
    return response
  } catch (error) {
    console.error("[auth/register] POST error:", error)
    return NextResponse.json({ error: "Kayıt oluşturulamadı." }, { status: 500 })
  }
}
