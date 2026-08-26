import { describe, expect, it } from "vitest"

import { parseEnvironment } from "@/lib/env"

function validEnvironment(overrides: Record<string, string | undefined> = {}) {
  return {
    NODE_ENV: "production",
    DATABASE_URL: "postgresql://portfolio_app:encoded%21password@postgres:5432/portfolio?schema=public",
    JWT_SECRET: "0123456789abcdef0123456789abcdef",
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
  })

  it("accepts only PostgreSQL connection URLs with credentials", () => {
    expect(() => parseEnvironment(validEnvironment({ DATABASE_URL: "file:./portfolio.db" }))).toThrow(/postgres/i)
    expect(() => parseEnvironment(validEnvironment({ DATABASE_URL: "postgresql://postgres:5432/portfolio" }))).toThrow(/credentials/i)
    expect(parseEnvironment(validEnvironment()).databaseUrl).toContain("postgresql://")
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
