import { SignJWT, jwtVerify } from "jose"

import { getEnvironment } from "@/lib/env"

const SESSION_ISSUER = "portfolio-benchmark-dashboard"
const SESSION_AUDIENCE = "portfolio-web"

export interface TokenPayload {
  userId: string
  username: string
  sessionVersion: number
}

export function getCookieName(): string {
  return getEnvironment().sessionCookieName
}

export function sessionCookieOptions() {
  const environment = getEnvironment()
  return {
    httpOnly: true,
    secure: environment.nodeEnv === "production",
    sameSite: "lax" as const,
    maxAge: environment.sessionTtlSeconds,
    path: "/",
  }
}

export function expiredSessionCookieOptions() {
  return { ...sessionCookieOptions(), maxAge: 0 }
}

function signingKey(): Uint8Array {
  return new TextEncoder().encode(getEnvironment().jwtSecret)
}

export async function signToken(payload: TokenPayload): Promise<string> {
  return new SignJWT({
    userId: payload.userId,
    username: payload.username,
    sessionVersion: payload.sessionVersion,
  })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuer(SESSION_ISSUER)
    .setAudience(SESSION_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(Math.floor(Date.now() / 1000) + getEnvironment().sessionTtlSeconds)
    .sign(signingKey())
}

export async function verifyToken(token: string): Promise<TokenPayload | null> {
  try {
    const { payload, protectedHeader } = await jwtVerify(token, signingKey(), {
      algorithms: ["HS256"],
      issuer: SESSION_ISSUER,
      audience: SESSION_AUDIENCE,
    })
    if (protectedHeader.typ !== "JWT" || typeof payload.userId !== "string" || !payload.userId
      || typeof payload.username !== "string" || !payload.username
      || typeof payload.sessionVersion !== "number"
      || !Number.isSafeInteger(payload.sessionVersion) || payload.sessionVersion < 0) {
      return null
    }
    return {
      userId: payload.userId,
      username: payload.username,
      sessionVersion: payload.sessionVersion,
    }
  } catch {
    return null
  }
}
