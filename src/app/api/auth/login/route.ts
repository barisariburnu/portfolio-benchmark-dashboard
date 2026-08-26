import { NextRequest, NextResponse } from "next/server"

import { db } from "@/lib/db"
import { getEnvironment } from "@/lib/env"
import { getCookieName, sessionCookieOptions, signToken } from "@/services/auth/session"
import {
  clearPersistedLoginFailures,
  createLoginThrottleKeys,
  reservePersistedLoginAttempt,
} from "@/services/auth/login-throttle"
import { verifyPasswordRecord } from "@/services/auth/password"
import { isSameOriginJsonRequest } from "@/services/auth/request-security"

const INVALID_CREDENTIALS = { error: "Kullanıcı adı veya şifre hatalı." }

function trustedClientAddress(request: NextRequest): string {
  return request.headers.get("x-real-ip")?.trim()
    || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    || "loopback-or-unknown"
}

export async function POST(request: NextRequest) {
  try {
    if (!isSameOriginJsonRequest(request)) {
      return NextResponse.json({ error: "İstek kaynağı veya içerik türü geçersiz." }, { status: 403 })
    }
    const body = await request.json() as { username?: unknown; password?: unknown }
    if (typeof body.username !== "string" || typeof body.password !== "string") {
      return NextResponse.json({ error: "Kullanıcı adı ve şifre gereklidir." }, { status: 400 })
    }
    const username = body.username.normalize("NFKC").trim().toLocaleLowerCase("en-US")
    const password = body.password
    if (!username || !password || password.length > 1024) {
      return NextResponse.json({ error: "Kullanıcı adı ve şifre gereklidir." }, { status: 400 })
    }

    const environment = getEnvironment()
    const failurePolicy = {
      maxFailures: environment.authRateLimitMaxFailures,
      windowSeconds: environment.authRateLimitWindowSeconds,
      blockSeconds: environment.authRateLimitBlockSeconds,
    }
    const throttleKeys = createLoginThrottleKeys({
      username,
      clientAddress: trustedClientAddress(request),
      secret: environment.jwtSecret,
    })
    const throttle = await reservePersistedLoginAttempt(throttleKeys, failurePolicy)
    if (!throttle.allowed) {
      return NextResponse.json(
        { error: "Çok fazla giriş denemesi. Lütfen daha sonra tekrar deneyin." },
        { status: 429, headers: { "Retry-After": String(throttle.retryAfterSeconds) } },
      )
    }

    const user = await db.user.findUnique({ where: { username } })
    const verification = await verifyPasswordRecord(password, user ? {
      passwordScheme: user.passwordScheme,
      passwordHash: user.passwordHash,
    } : null)

    if (!verification.valid || !user) {
      return NextResponse.json(INVALID_CREDENTIALS, { status: 401 })
    }

    if (verification.upgradedPasswordHash) {
      const upgrade = await db.user.updateMany({
        where: {
          id: user.id,
          passwordScheme: "LEGACY_SHA256",
          passwordHash: user.passwordHash,
        },
        data: {
          passwordScheme: "ARGON2ID",
          passwordHash: verification.upgradedPasswordHash,
        },
      })

      // A password change or another login may win the compare-and-swap. Never
      // mint a session from the stale verification result: authenticate once
      // more against the record that actually won.
      if (upgrade.count === 0) {
        const currentUser = await db.user.findUnique({ where: { id: user.id } })
        const currentVerification = await verifyPasswordRecord(password, currentUser ? {
          passwordScheme: currentUser.passwordScheme,
          passwordHash: currentUser.passwordHash,
        } : null)
        if (!currentUser || !currentVerification.valid) {
          return NextResponse.json(INVALID_CREDENTIALS, { status: 401 })
        }
      }
    }

    await clearPersistedLoginFailures(throttleKeys)
    const token = await signToken({
      userId: user.id,
      username: user.username,
      sessionVersion: user.sessionVersion,
    })
    const response = NextResponse.json({
      id: user.id,
      username: user.username,
      displayName: user.displayName,
      createdAt: user.createdAt,
    })
    response.cookies.set(getCookieName(), token, sessionCookieOptions())
    return response
  } catch (error) {
    console.error("[auth/login] POST error:", error)
    return NextResponse.json({ error: "Giriş yapılamadı." }, { status: 500 })
  }
}
