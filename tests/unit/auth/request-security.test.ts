import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

import {
  isSameOriginBrowserRequest,
  isSameOriginJsonRequest,
} from "@/services/auth/request-security"
import { resetEnvironmentCacheForTests } from "@/lib/env"

function request(headers: Record<string, string>, url = "https://portfolio.example/api/auth/login") {
  return new NextRequest(url, {
    method: "POST",
    headers,
  })
}

describe("authentication request origin boundary", () => {
  beforeEach(() => {
    vi.stubEnv("NODE_ENV", "test")
    vi.stubEnv("DATABASE_URL", "postgresql://test:test@127.0.0.1:55438/test")
    vi.stubEnv("JWT_SECRET", "0123456789abcdef0123456789abcdef")
    vi.stubEnv("APP_PUBLIC_ORIGIN", "https://portfolio.example")
    resetEnvironmentCacheForTests()
  })
  it("accepts same-origin JSON and non-browser API clients", () => {
    expect(isSameOriginJsonRequest(request({
      "content-type": "application/json; charset=utf-8",
      origin: "https://portfolio.example",
      "sec-fetch-site": "same-origin",
    }))).toBe(true)
    expect(isSameOriginJsonRequest(request({ "content-type": "application/json" }))).toBe(true)
    expect(isSameOriginJsonRequest(request({
      "content-type": "application/json",
      origin: "https://portfolio.example",
      "sec-fetch-site": "same-origin",
    }, "http://0.0.0.0:7505/api/auth/login"))).toBe(true)
  })

  it("rejects cross-origin requests and form-compatible content types", () => {
    expect(isSameOriginJsonRequest(request({
      "content-type": "application/json",
      origin: "https://attacker.example",
      "sec-fetch-site": "cross-site",
    }))).toBe(false)
    expect(isSameOriginJsonRequest(request({
      "content-type": "text/plain",
      origin: "https://attacker.example",
    }))).toBe(false)
    expect(isSameOriginBrowserRequest(request({ "sec-fetch-site": "cross-site" }))).toBe(false)
  })
})
