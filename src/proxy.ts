import { NextRequest, NextResponse } from "next/server"

import { getEnvironment } from "@/lib/env"
import {
  expiredSessionCookieOptions,
  getCookieName,
  verifyToken,
} from "@/services/auth/session"

const publicAuthApis = new Set([
  "/api/auth/login",
  "/api/auth/logout",
  "/api/auth/register",
])

export default async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl

  if (pathname === "/login" || publicAuthApis.has(pathname)) {
    return NextResponse.next()
  }
  if (pathname === "/register") {
    return getEnvironment().allowRegistration
      ? NextResponse.next()
      : NextResponse.redirect(new URL("/login", request.url))
  }
  if (pathname.startsWith("/_next/") || pathname === "/favicon.ico") {
    return NextResponse.next()
  }

  const token = request.cookies.get(getCookieName())?.value
  if (!token) {
    if (!pathname.startsWith("/api/")) {
      return NextResponse.redirect(new URL("/login", request.url))
    }
    return NextResponse.json({ error: "Oturum açmanız gerekiyor." }, { status: 401 })
  }

  const payload = await verifyToken(token)
  if (!payload) {
    if (!pathname.startsWith("/api/")) {
      const response = NextResponse.redirect(new URL("/login", request.url))
      response.cookies.set(getCookieName(), "", expiredSessionCookieOptions())
      return response
    }
    return NextResponse.json({ error: "Geçersiz oturum. Lütfen tekrar giriş yapın." }, { status: 401 })
  }

  return NextResponse.next()
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
}
