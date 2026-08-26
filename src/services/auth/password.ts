import { hash, verify } from "@node-rs/argon2"
import { createHash, timingSafeEqual } from "node:crypto"

export type PasswordScheme = "ARGON2ID" | "LEGACY_SHA256"

export interface PasswordRecord {
  passwordScheme: PasswordScheme
  passwordHash: string
}

export interface PasswordVerification {
  valid: boolean
  upgradedPasswordHash?: string
}

const ARGON2_OPTIONS = {
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
  outputLen: 32,
} as const

// Public, non-secret work factor used when there is no valid account hash. Keeping this encoded
// hash constant avoids creating a fresh salt and makes every negative path perform Argon2 work.
const DUMMY_ARGON2_HASH = "$argon2id$v=19$m=19456,t=2,p=1$uPiwbOIXtIsLYzVp759Ceg$dWWUDzEvHmsdWHURRTkAMLQi63ABt+1dUu7YB25aTx4"
const LEGACY_PATTERN = /^([a-f0-9]{32}):([a-f0-9]{64})$/i

export async function hashPassword(password: string): Promise<string> {
  return hash(password, ARGON2_OPTIONS)
}

async function constantNegative(password: string): Promise<PasswordVerification> {
  try {
    await verify(DUMMY_ARGON2_HASH, password)
  } catch {
    // The fixed hash is build-time controlled; retain a constant false result if the native
    // verifier itself fails rather than allowing malformed stored state to escape this boundary.
  }
  return { valid: false }
}

function verifyLegacySha256(password: string, passwordHash: string): boolean | null {
  const match = LEGACY_PATTERN.exec(passwordHash)
  if (!match) return null

  const salt = Buffer.from(match[1], "hex")
  const expected = Buffer.from(match[2], "hex")
  const actual = createHash("sha256")
    .update(Buffer.concat([Buffer.from(password), salt]))
    .digest()
  return actual.length === expected.length && timingSafeEqual(actual, expected)
}

export async function verifyPasswordRecord(
  password: string,
  record: PasswordRecord | null,
): Promise<PasswordVerification> {
  if (!record) return constantNegative(password)

  if (record.passwordScheme === "ARGON2ID") {
    try {
      return { valid: await verify(record.passwordHash, password) }
    } catch {
      return constantNegative(password)
    }
  }

  const legacyValid = verifyLegacySha256(password, record.passwordHash)
  if (legacyValid !== true) return constantNegative(password)

  return {
    valid: true,
    upgradedPasswordHash: await hashPassword(password),
  }
}
