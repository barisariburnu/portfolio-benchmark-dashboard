import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { resetEnvironmentCacheForTests } from "@/lib/env"

async function loadProxy() {
  return (await import("@/proxy")).default
}

describe("proxy authentication boundary", () => {
  beforeEach(() => {
    vi.stubEnv("NODE_ENV", "production")
    vi.stubEnv("DATABASE_URL", "postgresql://test:test@127.0.0.1:55438/test")
    vi.stubEnv("JWT_SECRET", "0123456789abcdef0123456789abcdef")
    vi.stubEnv("APP_PUBLIC_ORIGIN", "https://portfolio.example")
    vi.stubEnv("ALLOW_REGISTRATION", "false")
    resetEnvironmentCacheForTests()
  })

  it("does not exempt protected auth APIs when spoofed identity headers are supplied", async () => {
    const proxy = await loadProxy()
    const response = await proxy(new NextRequest("https://portfolio.example/api/auth/profile", {
      headers: { "x-user-id": "victim-id", "x-user-username": "victim" },
    }))

    expect(response.status).toBe(401)
    await expect(response.json()).resolves.toEqual({ error: "Oturum açmanız gerekiyor." })
  })

  it("keeps login public but redirects the disabled registration page", async () => {
    const proxy = await loadProxy()
    const login = await proxy(new NextRequest("https://portfolio.example/api/auth/login"))
    const registerPage = await proxy(new NextRequest("https://portfolio.example/register"))

    expect(login.headers.get("x-middleware-next")).toBe("1")
    expect(registerPage.status).toBe(307)
    expect(registerPage.headers.get("location")).toBe("https://portfolio.example/login")
  })
})
