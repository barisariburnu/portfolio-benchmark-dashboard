import { createHash } from "node:crypto"
import { describe, expect, it } from "vitest"

import {
  hashPassword,
  verifyPasswordRecord,
  type PasswordRecord,
} from "@/services/auth/password"

function legacyRecord(password: string): PasswordRecord {
  const saltHex = "00112233445566778899aabbccddeeff"
  const passwordHash = createHash("sha256")
    .update(Buffer.concat([Buffer.from(password), Buffer.from(saltHex, "hex")]))
    .digest("hex")
  return {
    passwordScheme: "LEGACY_SHA256",
    passwordHash: `${saltHex}:${passwordHash}`,
  }
}

describe("password verification boundary", () => {
  it("hashes new passwords with Argon2id and verifies only the matching password", async () => {
    const passwordHash = await hashPassword("correct horse battery staple")

    expect(passwordHash).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/)
    await expect(verifyPasswordRecord("correct horse battery staple", {
      passwordScheme: "ARGON2ID",
      passwordHash,
    })).resolves.toEqual({ valid: true })
    await expect(verifyPasswordRecord("wrong password", {
      passwordScheme: "ARGON2ID",
      passwordHash,
    })).resolves.toEqual({ valid: false })
  })

  it("accepts a valid legacy hash once and returns an Argon2id upgrade", async () => {
    const result = await verifyPasswordRecord("legacy-password", legacyRecord("legacy-password"))

    expect(result.valid).toBe(true)
    expect(result.upgradedPasswordHash).toMatch(/^\$argon2id\$/)
    await expect(verifyPasswordRecord("legacy-password", {
      passwordScheme: "ARGON2ID",
      passwordHash: result.upgradedPasswordHash!,
    })).resolves.toEqual({ valid: true })
    await expect(verifyPasswordRecord("not-the-password", legacyRecord("legacy-password")))
      .resolves.toEqual({ valid: false })
  })

  it("returns the same non-enumerating result for absent, malformed, and wrong records", async () => {
    const validArgon = await hashPassword("known-password")
    const results = await Promise.all([
      verifyPasswordRecord("guess", null),
      verifyPasswordRecord("guess", { passwordScheme: "LEGACY_SHA256", passwordHash: "malformed" }),
      verifyPasswordRecord("guess", { passwordScheme: "ARGON2ID", passwordHash: "malformed" }),
      verifyPasswordRecord("guess", { passwordScheme: "ARGON2ID", passwordHash: validArgon }),
    ])

    expect(results).toEqual([
      { valid: false },
      { valid: false },
      { valid: false },
      { valid: false },
    ])
  })
})

