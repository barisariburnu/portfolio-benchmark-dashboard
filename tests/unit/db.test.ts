import { afterAll, beforeEach, describe, expect, it, vi } from "vitest"

const databaseUrl = "postgresql://portfolio_test_admin:portfolio_test_only@127.0.0.1:55438/portfolio_test?schema=public"

describe("PostgreSQL Prisma pool", () => {
  beforeEach(() => {
    vi.stubEnv("NODE_ENV", "test")
    vi.stubEnv("DATABASE_URL", databaseUrl)
    vi.stubEnv("JWT_SECRET", "0123456789abcdef0123456789abcdef")
    vi.stubEnv("DATABASE_POOL_MAX", "7")
    vi.stubEnv("DATABASE_CONNECTION_TIMEOUT_MS", "3210")
    vi.stubEnv("DATABASE_IDLE_TIMEOUT_MS", "43210")
  })

  afterAll(() => {
    vi.unstubAllEnvs()
  })

  it("constructs one bounded pg Pool for the PrismaPg adapter", async () => {
    const { db, dbPool } = await import("@/lib/db")

    expect(db).toBeDefined()
    expect(dbPool.options.connectionString).toBe(databaseUrl)
    expect(dbPool.options.max).toBe(7)
    expect(dbPool.options.connectionTimeoutMillis).toBe(3210)
    expect(dbPool.options.idleTimeoutMillis).toBe(43210)

    await db.$queryRaw`select 1`
    await db.$disconnect()
    await dbPool.end()
  })
})
