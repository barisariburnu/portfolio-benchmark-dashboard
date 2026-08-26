import { createHmac } from "node:crypto"

export interface LoginThrottlePolicy {
  maxFailures: number
  windowSeconds: number
  blockSeconds: number
}

export interface LoginThrottleState {
  failedCount: number
  windowStartedAt: Date
  blockedUntil: Date | null
}

export interface LoginThrottleDecision {
  allowed: boolean
  retryAfterSeconds: number
}

export interface LoginThrottleKeys {
  address: string
  accountAddress: string
}

function privacyHash(secret: string, values: string[]): string {
  return createHmac("sha256", secret).update(JSON.stringify(values)).digest("hex")
}

export function createLoginThrottleKeys(input: {
  username: string
  clientAddress: string
  secret: string
}): LoginThrottleKeys {
  const username = input.username.normalize("NFKC").trim().toLocaleLowerCase("en-US")
  const clientAddress = input.clientAddress.normalize("NFKC").trim().toLocaleLowerCase("en-US")
  return {
    address: privacyHash(input.secret, ["address", clientAddress]),
    accountAddress: privacyHash(input.secret, ["account-address", username, clientAddress]),
  }
}

export function createLoginThrottleKey(input: {
  username: string
  clientAddress: string
  secret: string
}): string {
  return createLoginThrottleKeys(input).accountAddress
}

export function evaluateThrottle(
  state: LoginThrottleState | null,
  now: Date,
): LoginThrottleDecision {
  if (!state?.blockedUntil || state.blockedUntil.getTime() <= now.getTime()) {
    return { allowed: true, retryAfterSeconds: 0 }
  }
  return {
    allowed: false,
    retryAfterSeconds: Math.max(1, Math.ceil((state.blockedUntil.getTime() - now.getTime()) / 1000)),
  }
}

export function nextFailureState(
  state: LoginThrottleState | null,
  now: Date,
  policy: LoginThrottlePolicy,
): LoginThrottleState {
  const windowExpired = !state
    || now.getTime() - state.windowStartedAt.getTime() >= policy.windowSeconds * 1000
  const failedCount = windowExpired ? 1 : state.failedCount + 1
  return {
    failedCount,
    windowStartedAt: windowExpired ? now : state.windowStartedAt,
    blockedUntil: failedCount >= policy.maxFailures
      ? new Date(now.getTime() + policy.blockSeconds * 1000)
      : null,
  }
}

export async function getPersistedThrottleDecision(
  keyHash: string,
  now = new Date(),
): Promise<LoginThrottleDecision> {
  const { db } = await import("@/lib/db")
  const state = await db.authThrottle.findUnique({ where: { keyHash } })
  return evaluateThrottle(state, now)
}

export async function reservePersistedLoginAttempt(
  keys: LoginThrottleKeys,
  policy: LoginThrottlePolicy,
  now = new Date(),
): Promise<LoginThrottleDecision> {
  const { db } = await import("@/lib/db")
  const keyHashes = [keys.address, keys.accountAddress]

  return db.$transaction(async (transaction) => {
    // Every username from one address shares this transaction-scoped lock.
    // This makes the pre-auth reservation atomic even when the row is absent.
    await transaction.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${keys.address}, 0))::text AS locked`

    const currentRows = await transaction.authThrottle.findMany({
      where: { keyHash: { in: keyHashes } },
    })
    const currentByKey = new Map(currentRows.map((row) => [row.keyHash, row]))
    const decisions = keyHashes.map((keyHash) => evaluateThrottle(currentByKey.get(keyHash) ?? null, now))
    const blocked = decisions.find((decision) => !decision.allowed)
    if (blocked) return blocked

    for (const keyHash of keyHashes) {
      const next = nextFailureState(currentByKey.get(keyHash) ?? null, now, policy)
      await transaction.authThrottle.upsert({
        where: { keyHash },
        create: { keyHash, ...next, updatedAt: now },
        update: { ...next, updatedAt: now },
      })
    }

    // A blocked address limits how many arbitrary account keys can be created;
    // this opportunistic cleanup also bounds historical buckets.
    const retentionSeconds = Math.max(policy.windowSeconds, policy.blockSeconds) * 2
    await transaction.authThrottle.deleteMany({
      where: {
        updatedAt: { lt: new Date(now.getTime() - retentionSeconds * 1000) },
        keyHash: { notIn: keyHashes },
      },
    })
    return { allowed: true, retryAfterSeconds: 0 }
  })
}

export async function recordPersistedLoginFailure(
  keyHash: string,
  policy: LoginThrottlePolicy,
  now = new Date(),
): Promise<LoginThrottleState> {
  const { db } = await import("@/lib/db")

  return db.$transaction(async (transaction) => {
    await transaction.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${keyHash}, 0))::text AS locked`
    const current = await transaction.authThrottle.findUnique({ where: { keyHash } })
    const next = nextFailureState(current, now, policy)
    await transaction.authThrottle.upsert({
      where: { keyHash },
      create: { keyHash, ...next, updatedAt: now },
      update: { ...next, updatedAt: now },
    })
    return next
  })
}

export async function clearPersistedLoginFailures(keyHash: string | LoginThrottleKeys): Promise<void> {
  const { db } = await import("@/lib/db")
  if (typeof keyHash === "string") {
    await db.authThrottle.deleteMany({ where: { keyHash } })
    return
  }

  await db.$transaction(async (transaction) => {
    await transaction.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${keyHash.address}, 0))::text AS locked`
    await transaction.authThrottle.deleteMany({ where: { keyHash: keyHash.accountAddress } })

    const addressState = await transaction.authThrottle.findUnique({
      where: { keyHash: keyHash.address },
    })
    if (!addressState) return
    if (addressState.failedCount <= 1) {
      await transaction.authThrottle.delete({ where: { keyHash: keyHash.address } })
      return
    }
    await transaction.authThrottle.update({
      where: { keyHash: keyHash.address },
      data: {
        failedCount: { decrement: 1 },
        blockedUntil: null,
      },
    })
  })
}
