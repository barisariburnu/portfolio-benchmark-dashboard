import { Pool } from "pg"
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest"

import { resetEnvironmentCacheForTests } from "@/lib/env"
import {
  clearPersistedLoginFailures,
  createLoginThrottleKey,
  createLoginThrottleKeys,
  getPersistedThrottleDecision,
  recordPersistedLoginFailure,
  reservePersistedLoginAttempt,
} from "@/services/auth/login-throttle"

const databaseUrl = process.env.TEST_DATABASE_URL
  ?? "postgresql://portfolio_test_admin:portfolio_test_only@127.0.0.1:55438/portfolio_test"
const pool = new Pool({ connectionString: databaseUrl })

describe("persisted PostgreSQL login throttle", () => {
  beforeEach(async () => {
    vi.stubEnv("NODE_ENV", "test")
    vi.stubEnv("DATABASE_URL", databaseUrl)
    vi.stubEnv("JWT_SECRET", "0123456789abcdef0123456789abcdef")
    resetEnvironmentCacheForTests()
    await pool.query(`truncate table "AuthThrottle"`)
  })

  afterAll(async () => {
    await pool.end()
  })

  it("persists a privacy key, blocks at the threshold, and clears on success", async () => {
    const keyHash = createLoginThrottleKey({
      username: "owner",
      clientAddress: "203.0.113.10",
      secret: "0123456789abcdef0123456789abcdef",
    })
    const policy = { maxFailures: 3, windowSeconds: 60, blockSeconds: 120 }
    const now = new Date("2026-08-26T10:00:00.000Z")

    await recordPersistedLoginFailure(keyHash, policy, now)
    await recordPersistedLoginFailure(keyHash, policy, new Date("2026-08-26T10:00:01.000Z"))
    await recordPersistedLoginFailure(keyHash, policy, new Date("2026-08-26T10:00:02.000Z"))

    await expect(getPersistedThrottleDecision(keyHash, new Date("2026-08-26T10:00:03.000Z")))
      .resolves.toEqual({ allowed: false, retryAfterSeconds: 119 })
    const stored = await pool.query(`select "keyHash", "failedCount" from "AuthThrottle"`)
    expect(stored.rows).toEqual([{ keyHash, failedCount: 3 }])
    expect(JSON.stringify(stored.rows)).not.toContain("owner")
    expect(JSON.stringify(stored.rows)).not.toContain("203.0.113.10")

    await clearPersistedLoginFailures(keyHash)
    await expect(getPersistedThrottleDecision(keyHash, new Date("2026-08-26T10:00:03.000Z")))
      .resolves.toEqual({ allowed: true, retryAfterSeconds: 0 })
  })

  it("atomically caps parallel attempts and bounds arbitrary account buckets per address", async () => {
    const policy = { maxFailures: 3, windowSeconds: 60, blockSeconds: 120 }
    const now = new Date("2026-08-26T10:00:00.000Z")
    const attempts = Array.from({ length: 12 }, (_, index) => reservePersistedLoginAttempt(
      createLoginThrottleKeys({
        username: `missing-${index}`,
        clientAddress: "203.0.113.50",
        secret: "0123456789abcdef0123456789abcdef",
      }),
      policy,
      now,
    ))

    const decisions = await Promise.all(attempts)
    expect(decisions.filter((decision) => decision.allowed)).toHaveLength(3)
    expect(decisions.filter((decision) => !decision.allowed)).toHaveLength(9)

    const stored = await pool.query(`select count(*)::int as count from "AuthThrottle"`)
    // One shared address row plus at most one account row for each allowed attempt.
    expect(stored.rows[0].count).toBeLessThanOrEqual(4)
  })

  it("does not let a successful attacker account erase prior address-wide failures", async () => {
    const policy = { maxFailures: 3, windowSeconds: 60, blockSeconds: 120 }
    const now = new Date("2026-08-26T10:00:00.000Z")
    const input = (username: string) => createLoginThrottleKeys({
      username,
      clientAddress: "203.0.113.60",
      secret: "0123456789abcdef0123456789abcdef",
    })

    await reservePersistedLoginAttempt(input("victim-1"), policy, now)
    await reservePersistedLoginAttempt(input("victim-2"), policy, now)
    const attackerKeys = input("attacker-owned")
    await reservePersistedLoginAttempt(attackerKeys, policy, now)
    await clearPersistedLoginFailures(attackerKeys)

    const addressRow = await pool.query(
      `select "failedCount", "blockedUntil" from "AuthThrottle" where "keyHash" = $1`,
      [attackerKeys.address],
    )
    expect(addressRow.rows[0]).toMatchObject({ failedCount: 2, blockedUntil: null })

    await expect(reservePersistedLoginAttempt(input("victim-3"), policy, now))
      .resolves.toMatchObject({ allowed: true })
    await expect(reservePersistedLoginAttempt(input("victim-4"), policy, now))
      .resolves.toMatchObject({ allowed: false })
  })
})
