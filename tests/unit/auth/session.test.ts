import { beforeEach, describe, expect, it, vi } from "vitest"

const { findUser } = vi.hoisted(() => ({ findUser: vi.fn() }))
vi.mock("@/lib/db", () => ({
  db: { user: { findUnique: findUser } },
}))

import {
  getCookieName,
  getUserFromRequest,
  sessionCookieOptions,
  signToken,
  verifyToken,
} from "@/lib/auth"
import { resetEnvironmentCacheForTests } from "@/lib/env"

function configureEnvironment(nodeEnv: "production" | "test" = "test") {
  vi.stubEnv("NODE_ENV", nodeEnv)
  vi.stubEnv("DATABASE_URL", "postgresql://test:test@127.0.0.1:55438/test")
  vi.stubEnv("JWT_SECRET", "0123456789abcdef0123456789abcdef")
  vi.stubEnv("APP_PUBLIC_ORIGIN", "https://portfolio.example")
  vi.stubEnv("SESSION_COOKIE_NAME", "portfolio_session")
  vi.stubEnv("SESSION_TTL_SECONDS", "600")
  resetEnvironmentCacheForTests()
}

describe("signed session boundary", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    configureEnvironment()
  })

  it("never accepts externally supplied x-user identity headers", async () => {
    const request = new Request("https://portfolio.example/api/portfolio", {
      headers: {
        "x-user-id": "victim-id",
        "x-user-username": "victim",
      },
    })

    await expect(getUserFromRequest(request)).resolves.toBeNull()
    expect(findUser).not.toHaveBeenCalled()
  })

  it("accepts a valid signed cookie only while the user still exists", async () => {
    const token = await signToken({ userId: "user-1", username: "old-name", sessionVersion: 4 })
    const request = new Request("https://portfolio.example/api/portfolio", {
      headers: { cookie: `${getCookieName()}=${token}` },
    })
    findUser.mockResolvedValueOnce({ id: "user-1", username: "current-name", sessionVersion: 4 })

    await expect(getUserFromRequest(request)).resolves.toEqual({
      userId: "user-1",
      username: "current-name",
    })
    expect(findUser).toHaveBeenCalledWith({
      where: { id: "user-1" },
      select: { id: true, username: true, sessionVersion: true },
    })

    findUser.mockResolvedValueOnce(null)
    await expect(getUserFromRequest(request)).resolves.toBeNull()
  })

  it("rejects a copied token after the database session version changes", async () => {
    const token = await signToken({ userId: "user-1", username: "owner", sessionVersion: 2 })
    const request = new Request("https://portfolio.example/api/portfolio", {
      headers: { cookie: `${getCookieName()}=${token}` },
    })
    findUser.mockResolvedValueOnce({ id: "user-1", username: "owner", sessionVersion: 3 })

    await expect(getUserFromRequest(request)).resolves.toBeNull()
  })

  it("rejects tampered and expired tokens", async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-08-26T10:00:00.000Z"))
    const token = await signToken({ userId: "user-1", username: "owner", sessionVersion: 0 })
    const [header, payload, signature] = token.split(".")
    const tamperedSignature = `${signature[0] === "a" ? "b" : "a"}${signature.slice(1)}`

    await expect(verifyToken(`${header}.${payload}.${tamperedSignature}`)).resolves.toBeNull()
    vi.setSystemTime(new Date("2026-08-26T10:10:01.000Z"))
    await expect(verifyToken(token)).resolves.toBeNull()
    vi.useRealTimers()
  })

  it("uses HttpOnly Secure SameSite=Lax cookies in production", () => {
    configureEnvironment("production")
    expect(sessionCookieOptions()).toEqual({
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      maxAge: 600,
      path: "/",
    })
  })
})
