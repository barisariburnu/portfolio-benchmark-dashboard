import { describe, expect, it } from "vitest"

import { parseEnvironment } from "@/lib/env"

function validEnvironment(overrides: Record<string, string | undefined> = {}) {
  return {
    NODE_ENV: "production",
    DATABASE_URL: "postgresql://portfolio_app:encoded%21password@postgres:5432/portfolio?schema=public",
    JWT_SECRET: "0123456789abcdef0123456789abcdef",
    APP_PUBLIC_ORIGIN: "https://portfolio.example",
    ALLOW_REGISTRATION: "false",
    POSTGRES_HOST_PORT: "55437",
    POSTGRES_TEST_HOST_PORT: "55438",
    APP_HOST_PORT: "7505",
    ...overrides,
  }
}

describe("typed environment configuration", () => {
  it("requires database and JWT secrets with no usable fallback", () => {
    expect(() => parseEnvironment(validEnvironment({ DATABASE_URL: undefined }))).toThrow(/DATABASE_URL.*required/i)
    expect(() => parseEnvironment(validEnvironment({ JWT_SECRET: undefined }))).toThrow(/JWT_SECRET.*required/i)
    expect(() => parseEnvironment(validEnvironment({ JWT_SECRET: "too-short" }))).toThrow(/32.*bytes/i)
    expect(() => parseEnvironment(validEnvironment({
      JWT_SECRET: "portfolio-benchmark-dashboard-secret-key-change-in-production",
    }))).toThrow(/placeholder|known|unsafe/i)
  })

  it("accepts only PostgreSQL connection URLs with credentials", () => {
    expect(() => parseEnvironment(validEnvironment({ DATABASE_URL: "file:./portfolio.db" }))).toThrow(/postgres/i)
    expect(() => parseEnvironment(validEnvironment({ DATABASE_URL: "postgresql://postgres:5432/portfolio" }))).toThrow(/credentials/i)
    expect(parseEnvironment(validEnvironment()).databaseUrl).toContain("postgresql://")
  })

  it("requires an exact HTTPS public origin in production", () => {
    expect(parseEnvironment(validEnvironment()).appPublicOrigin).toBe("https://portfolio.example")
    expect(() => parseEnvironment(validEnvironment({ APP_PUBLIC_ORIGIN: undefined }))).toThrow(/APP_PUBLIC_ORIGIN.*required/i)
    expect(() => parseEnvironment(validEnvironment({ APP_PUBLIC_ORIGIN: "http://portfolio.example" }))).toThrow(/HTTPS/i)
    expect(() => parseEnvironment(validEnvironment({ APP_PUBLIC_ORIGIN: "https://portfolio.example/path" }))).toThrow(/origin/i)
  })

  it("uses the approved unique host port and rejects collisions or invalid ports", () => {
    expect(parseEnvironment(validEnvironment()).postgresHostPort).toBe(55437)
    expect(() => parseEnvironment(validEnvironment({ POSTGRES_HOST_PORT: "7505" }))).toThrow(/unique|collision/i)
    expect(() => parseEnvironment(validEnvironment({ POSTGRES_TEST_HOST_PORT: "55437" }))).toThrow(/unique|collision/i)
    expect(() => parseEnvironment(validEnvironment({ POSTGRES_HOST_PORT: "70000" }))).toThrow(/port/i)
  })

  it("disables registration by default and parses an explicit opt-in", () => {
    expect(parseEnvironment(validEnvironment({ ALLOW_REGISTRATION: undefined })).allowRegistration).toBe(false)
    expect(parseEnvironment(validEnvironment({ ALLOW_REGISTRATION: "true" })).allowRegistration).toBe(true)
    expect(() => parseEnvironment(validEnvironment({ ALLOW_REGISTRATION: "yes" }))).toThrow(/ALLOW_REGISTRATION/i)
  })

  it("rejects cookie names that cannot be serialized safely", () => {
    expect(parseEnvironment(validEnvironment({ SESSION_COOKIE_NAME: "portfolio_session" })).sessionCookieName)
      .toBe("portfolio_session")
    for (const invalid of ["bad;name", "bad name", "bad=name", "\r\ninjected"]) {
      expect(() => parseEnvironment(validEnvironment({ SESSION_COOKIE_NAME: invalid })))
        .toThrow(/SESSION_COOKIE_NAME/i)
    }
  })

  it("bounds database pool and timeout configuration", () => {
    const parsed = parseEnvironment(validEnvironment({
      DATABASE_POOL_MAX: "12",
      DATABASE_CONNECTION_TIMEOUT_MS: "4000",
      DATABASE_IDLE_TIMEOUT_MS: "45000",
    }))
    expect(parsed.databasePoolMax).toBe(12)
    expect(parsed.databaseConnectionTimeoutMs).toBe(4000)
    expect(parsed.databaseIdleTimeoutMs).toBe(45000)
    expect(() => parseEnvironment(validEnvironment({ DATABASE_POOL_MAX: "0" }))).toThrow(/DATABASE_POOL_MAX/i)
    expect(() => parseEnvironment(validEnvironment({ DATABASE_POOL_MAX: "101" }))).toThrow(/DATABASE_POOL_MAX/i)
  })
})
