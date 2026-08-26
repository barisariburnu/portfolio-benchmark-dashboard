import { describe, expect, it } from "vitest"

import {
  createLoginThrottleKey,
  createLoginThrottleKeys,
  evaluateThrottle,
  nextFailureState,
  type LoginThrottleState,
} from "@/services/auth/login-throttle"

const policy = {
  maxFailures: 3,
  windowSeconds: 60,
  blockSeconds: 120,
}

describe("login throttling", () => {
  it("uses a keyed privacy hash without storing the username or address", () => {
    const first = createLoginThrottleKey({
      username: "  Owner  ",
      clientAddress: "203.0.113.10",
      secret: "0123456789abcdef0123456789abcdef",
    })
    const normalized = createLoginThrottleKey({
      username: "owner",
      clientAddress: "203.0.113.10",
      secret: "0123456789abcdef0123456789abcdef",
    })

    expect(first).toBe(normalized)
    expect(first).toMatch(/^[a-f0-9]{64}$/)
    expect(first).not.toContain("owner")
    expect(first).not.toContain("203.0.113.10")
    expect(createLoginThrottleKey({
      username: "owner",
      clientAddress: "203.0.113.11",
      secret: "0123456789abcdef0123456789abcdef",
    })).not.toBe(first)

    const keys = createLoginThrottleKeys({
      username: "owner",
      clientAddress: "203.0.113.10",
      secret: "0123456789abcdef0123456789abcdef",
    })
    const anotherUsername = createLoginThrottleKeys({
      username: "random-account",
      clientAddress: "203.0.113.10",
      secret: "0123456789abcdef0123456789abcdef",
    })
    expect(keys.address).toBe(anotherUsername.address)
    expect(keys.accountAddress).not.toBe(anotherUsername.accountAddress)
  })

  it("blocks only after the configured failures and exposes a bounded retry delay", () => {
    const startedAt = new Date("2026-08-26T10:00:00.000Z")
    let state: LoginThrottleState | null = null

    state = nextFailureState(state, startedAt, policy)
    expect(evaluateThrottle(state, startedAt)).toEqual({ allowed: true, retryAfterSeconds: 0 })
    state = nextFailureState(state, new Date("2026-08-26T10:00:10.000Z"), policy)
    expect(evaluateThrottle(state, new Date("2026-08-26T10:00:10.000Z"))).toEqual({ allowed: true, retryAfterSeconds: 0 })
    state = nextFailureState(state, new Date("2026-08-26T10:00:20.000Z"), policy)
    expect(evaluateThrottle(state, new Date("2026-08-26T10:00:20.000Z"))).toEqual({
      allowed: false,
      retryAfterSeconds: 120,
    })
    expect(evaluateThrottle(state, new Date("2026-08-26T10:02:21.000Z"))).toEqual({
      allowed: true,
      retryAfterSeconds: 0,
    })
  })

  it("starts a clean window after expiry rather than carrying old failures forward", () => {
    const initial: LoginThrottleState = {
      failedCount: 2,
      windowStartedAt: new Date("2026-08-26T10:00:00.000Z"),
      blockedUntil: null,
    }
    const reset = nextFailureState(initial, new Date("2026-08-26T10:01:01.000Z"), policy)

    expect(reset).toEqual({
      failedCount: 1,
      windowStartedAt: new Date("2026-08-26T10:01:01.000Z"),
      blockedUntil: null,
    })
  })
})
