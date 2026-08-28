import { Prisma } from "@prisma/client"
import { Pool } from "pg"
import { afterAll, beforeEach, describe, expect, it } from "vitest"

const pool = new Pool({
  connectionString: process.env.TEST_DATABASE_URL
    ?? "postgresql://portfolio_test_admin:portfolio_test_only@127.0.0.1:55438/portfolio_test",
  max: 2,
  connectionTimeoutMillis: 3000,
  idleTimeoutMillis: 1000,
})

async function expectPgCode(action: () => Promise<unknown>, code: string) {
  try {
    await action()
    throw new Error(`Expected PostgreSQL error ${code}`)
  } catch (error) {
    expect(error).toMatchObject({ code })
  }
}

describe("PostgreSQL portfolio schema", () => {
  beforeEach(async () => {
    await pool.query(`
      truncate table
        "AuthThrottle", "BenchmarkDefinition", "MarketObservation",
        "DividendEvent", "Trade", "CapitalFlow", "Setting", "User"
      restart identity cascade
    `)
  })

  afterAll(async () => {
    await pool.end()
  })

  it("omits FX persistence from Prisma and PostgreSQL", async () => {
    const modelNames = Prisma.dmmf.datamodel.models.map((model) => model.name)
    const tables = await pool.query<{ table_name: string }>(`
      select table_name
      from information_schema.tables
      where table_schema = 'public' and table_type = 'BASE TABLE'
    `)
    const tableNames = tables.rows.map((row) => row.table_name)

    expect(modelNames).not.toContain("FxObservation")
    expect(tableNames).not.toContain("FxObservation")
  })

  it("round-trips every declared financial Decimal scale exactly", async () => {
    await pool.query(`insert into "User" (id, username, "passwordHash", "passwordScheme", "updatedAt") values ('u1', 'owner', 'hash', 'ARGON2ID', now())`)
    await pool.query(`
      insert into "CapitalFlow" (id, "userId", kind, "marketDate", "amountUSD", sequence, "updatedAt")
      values ('f1', 'u1', 'DEPOSIT', date '2025-01-02', 123456789012.123456, 1, now())
    `)
    await pool.query(`
      insert into "Trade" (id, "userId", kind, symbol, "marketDate", "priceUSD", quantity, "commissionUSD", "capitalFlowId", sequence, "updatedAt")
      values ('t1', 'u1', 'BUY', 'VTI', date '2025-01-02', 1234567890.12345678, 0.123456789012, 1.123456, 'f1', 2, now())
    `)

    const flow = await pool.query(`select "amountUSD"::text as value from "CapitalFlow" where id = 'f1'`)
    const trade = await pool.query(`select "priceUSD"::text as price, quantity::text, "commissionUSD"::text as commission from "Trade" where id = 't1'`)
    expect(flow.rows[0].value).toBe("123456789012.123456")
    expect(trade.rows[0]).toEqual({
      price: "1234567890.12345678",
      quantity: "0.123456789012",
      commission: "1.123456",
    })
  })

  it("requires ownership and enforces foreign keys", async () => {
    await pool.query(`insert into "User" (id, username, "passwordHash", "passwordScheme", "updatedAt") values ('u1', 'owner', 'hash', 'ARGON2ID', now())`)

    await expectPgCode(
      () => pool.query(`insert into "Setting" (id, key, value, "updatedAt") values ('s1', 'currency', 'USD', now())`),
      "23502",
    )
    await expectPgCode(
      () => pool.query(`insert into "CapitalFlow" (id, "userId", kind, "marketDate", "amountUSD", sequence, "updatedAt") values ('f1', 'missing', 'DEPOSIT', current_date, 10, 1, now())`),
      "23503",
    )
  })

  it("enforces user settings and observation uniqueness", async () => {
    await pool.query(`insert into "User" (id, username, "passwordHash", "passwordScheme", "updatedAt") values ('u1', 'owner', 'hash', 'ARGON2ID', now())`)
    await expectPgCode(
      () => pool.query(`insert into "User" (id, username, "passwordHash", "passwordScheme", "updatedAt") values ('u2', 'owner', 'hash', 'ARGON2ID', now())`),
      "23505",
    )
    await pool.query(`insert into "Setting" (id, "userId", key, value, "updatedAt") values ('s1', 'u1', 'currency', 'USD', now())`)
    await expectPgCode(
      () => pool.query(`insert into "Setting" (id, "userId", key, value, "updatedAt") values ('s2', 'u1', 'currency', 'TRY', now())`),
      "23505",
    )
    await pool.query(`insert into "MarketObservation" (id, symbol, "marketDate", source, "closeUSD", freshness, "fetchedAt") values ('m1', 'VTI', current_date, 'fixture', 100, 'FRESH', now())`)
    await expectPgCode(
      () => pool.query(`insert into "MarketObservation" (id, symbol, "marketDate", source, "closeUSD", freshness, "fetchedAt") values ('m2', 'VTI', current_date, 'fixture', 101, 'FRESH', now())`),
      "23505",
    )
  })

  it("prevents linking a trade to another user's capital flow", async () => {
    await pool.query(`
      insert into "User" (id, username, "passwordHash", "passwordScheme", "updatedAt") values
      ('u1', 'owner1', 'hash', 'ARGON2ID', now()), ('u2', 'owner2', 'hash', 'ARGON2ID', now())
    `)
    await pool.query(`insert into "CapitalFlow" (id, "userId", kind, "marketDate", "amountUSD", sequence, "updatedAt") values ('f1', 'u1', 'DEPOSIT', current_date, 101, 1, now())`)
    await expectPgCode(
      () => pool.query(`
        insert into "Trade" (id, "userId", kind, symbol, "marketDate", "priceUSD", quantity, "commissionUSD", "capitalFlowId", sequence, "updatedAt")
        values ('t1', 'u2', 'BUY', 'VTI', current_date, 100, 1, 1, 'f1', 2, now())
      `),
      "23503",
    )
  })

  it("accepts a DRIP whose net amount is the six-decimal rounded reinvestment value", async () => {
    await pool.query(`insert into "User" (id, username, "passwordHash", "passwordScheme", "updatedAt") values ('u1', 'owner', 'hash', 'ARGON2ID', now())`)
    await expect(pool.query(`
      insert into "DividendEvent" (
        id, "userId", kind, symbol, "marketDate", "netUSD", "reinvestmentPriceUSD",
        "reinvestedQuantity", sequence, "updatedAt"
      ) values ('d1', 'u1', 'DRIP', 'VTI', current_date, 12.648905, 102.45678900, 0.123456000000, 1, now())
    `)).resolves.toMatchObject({ rowCount: 1 })
  })
})
