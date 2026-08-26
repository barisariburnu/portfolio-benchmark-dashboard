import { createHash } from "node:crypto"
import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  findUser: vi.fn(),
  createUser: vi.fn(),
  updateUsers: vi.fn(),
  throttleDecision: vi.fn(),
  clearFailures: vi.fn(),
}))

vi.mock("@/lib/db", () => ({
  db: {
    user: {
      findUnique: mocks.findUser,
      create: mocks.createUser,
      updateMany: mocks.updateUsers,
    },
  },
}))

vi.mock("@/services/auth/login-throttle", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/services/auth/login-throttle")>(),
  reservePersistedLoginAttempt: mocks.throttleDecision,
  clearPersistedLoginFailures: mocks.clearFailures,
}))

import { POST as login } from "@/app/api/auth/login/route"
import { POST as register } from "@/app/api/auth/register/route"
import { resetEnvironmentCacheForTests } from "@/lib/env"
import { hashPassword } from "@/services/auth/password"

function legacyHash(password: string): string {
  const saltHex = "00112233445566778899aabbccddeeff"
  return `${saltHex}:${createHash("sha256")
    .update(Buffer.concat([Buffer.from(password), Buffer.from(saltHex, "hex")]))
    .digest("hex")}`
}

function request(path: string, body: unknown, headers: Record<string, string> = {}) {
  return new NextRequest(`https://portfolio.example${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-real-ip": "203.0.113.10", ...headers },
    body: JSON.stringify(body),
  })
}

function configureEnvironment(registration = false) {
  vi.stubEnv("NODE_ENV", "production")
  vi.stubEnv("DATABASE_URL", "postgresql://test:test@127.0.0.1:55438/test")
  vi.stubEnv("JWT_SECRET", "0123456789abcdef0123456789abcdef")
  vi.stubEnv("APP_PUBLIC_ORIGIN", "https://portfolio.example")
  vi.stubEnv("ALLOW_REGISTRATION", registration ? "true" : "false")
  vi.stubEnv("AUTH_RATE_LIMIT_MAX_FAILURES", "3")
  vi.stubEnv("AUTH_RATE_LIMIT_WINDOW_SECONDS", "60")
  vi.stubEnv("AUTH_RATE_LIMIT_BLOCK_SECONDS", "120")
  resetEnvironmentCacheForTests()
}

describe("authentication routes", () => {
  beforeEach(() => {
    for (const mock of Object.values(mocks)) mock.mockReset()
    configureEnvironment()
    mocks.throttleDecision.mockResolvedValue({ allowed: true, retryAfterSeconds: 0 })
    mocks.clearFailures.mockResolvedValue(undefined)
  })

  it("returns the same response for an absent account and a wrong password", async () => {
    mocks.findUser.mockResolvedValueOnce(null)
    const absent = await login(request("/api/auth/login", { username: "missing", password: "guess" }))

    mocks.findUser.mockResolvedValueOnce({
      id: "user-1",
      username: "owner",
      displayName: "Owner",
      createdAt: new Date("2025-01-01T00:00:00.000Z"),
      passwordScheme: "LEGACY_SHA256",
      passwordHash: legacyHash("correct"),
      sessionVersion: 0,
    })
    const wrong = await login(request("/api/auth/login", { username: "owner", password: "guess" }))

    expect(absent.status).toBe(401)
    expect(wrong.status).toBe(401)
    expect(await absent.json()).toEqual(await wrong.json())
    expect(mocks.throttleDecision).toHaveBeenCalledTimes(2)
  })

  it("upgrades a valid legacy password and issues a secure session cookie", async () => {
    mocks.findUser.mockResolvedValue({
      id: "user-1",
      username: "owner",
      displayName: "Owner",
      createdAt: new Date("2025-01-01T00:00:00.000Z"),
      passwordScheme: "LEGACY_SHA256",
      passwordHash: legacyHash("correct"),
      sessionVersion: 0,
    })
    mocks.updateUsers.mockResolvedValue({ count: 1 })

    const response = await login(request("/api/auth/login", { username: " OWNER ", password: "correct" }))
    const cookie = response.headers.get("set-cookie") ?? ""

    expect(response.status).toBe(200)
    expect(mocks.updateUsers).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: "user-1", passwordScheme: "LEGACY_SHA256" }),
      data: expect.objectContaining({ passwordScheme: "ARGON2ID" }),
    }))
    expect(mocks.clearFailures).toHaveBeenCalledOnce()
    expect(cookie).toContain("portfolio_session=")
    expect(cookie).toContain("HttpOnly")
    expect(cookie).toContain("Secure")
    expect(cookie).toContain("SameSite=lax")
  })

  it("does not issue a session if a concurrent password change wins the legacy upgrade race", async () => {
    mocks.findUser
      .mockResolvedValueOnce({
        id: "user-1",
        username: "owner",
        displayName: "Owner",
        createdAt: new Date("2025-01-01T00:00:00.000Z"),
        passwordScheme: "LEGACY_SHA256",
        passwordHash: legacyHash("correct"),
        sessionVersion: 0,
      })
      .mockResolvedValueOnce({
        id: "user-1",
        username: "owner",
        passwordScheme: "ARGON2ID",
        passwordHash: await hashPassword("concurrently-changed"),
      })
    mocks.updateUsers.mockResolvedValue({ count: 0 })

    const response = await login(request("/api/auth/login", { username: "owner", password: "correct" }))

    expect(response.status).toBe(401)
    expect(mocks.clearFailures).not.toHaveBeenCalled()
  })

  it("returns 429 before account lookup while a privacy bucket is blocked", async () => {
    mocks.throttleDecision.mockResolvedValue({ allowed: false, retryAfterSeconds: 77 })

    const response = await login(request("/api/auth/login", { username: "owner", password: "guess" }))

    expect(response.status).toBe(429)
    expect(response.headers.get("retry-after")).toBe("77")
    expect(mocks.findUser).not.toHaveBeenCalled()
  })

  it("rejects cross-origin and form-compatible login submissions before authentication work", async () => {
    const crossOrigin = await login(request("/api/auth/login", {
      username: "owner",
      password: "guess",
    }, { origin: "https://attacker.example", "sec-fetch-site": "cross-site" }))
    const textForm = new NextRequest("https://portfolio.example/api/auth/login", {
      method: "POST",
      headers: { "content-type": "text/plain", origin: "https://attacker.example" },
      body: JSON.stringify({ username: "owner", password: "guess" }),
    })

    expect(crossOrigin.status).toBe(403)
    expect((await login(textForm)).status).toBe(403)
    expect(mocks.throttleDecision).not.toHaveBeenCalled()
    expect(mocks.findUser).not.toHaveBeenCalled()
  })

  it("does not create an account when registration is disabled", async () => {
    const response = await register(request("/api/auth/register", {
      username: "new-owner",
      password: "new-password",
    }))

    expect(response.status).toBe(404)
    expect(mocks.createUser).not.toHaveBeenCalled()
  })

  it("preserves explicit registration opt-in with Argon2id storage", async () => {
    configureEnvironment(true)
    mocks.findUser.mockResolvedValue(null)
    mocks.createUser.mockResolvedValue({
      id: "new-user",
      username: "new_owner",
      displayName: "New Owner",
      createdAt: new Date("2026-08-26T10:00:00.000Z"),
      sessionVersion: 0,
    })

    const response = await register(request("/api/auth/register", {
      username: " New_Owner ",
      password: "new-password",
      displayName: "New Owner",
    }))

    expect(response.status).toBe(201)
    expect(mocks.createUser).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        username: "new_owner",
        passwordScheme: "ARGON2ID",
        passwordHash: expect.stringMatching(/^\$argon2id\$/),
      }),
    }))
  })
})
