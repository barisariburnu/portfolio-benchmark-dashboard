import { createHash } from "node:crypto"
import { APIRequestContext, expect, request as playwrightRequest, test } from "@playwright/test"
import { Pool } from "pg"

const databaseUrl = process.env.TEST_DATABASE_URL
  ?? "postgresql://portfolio_test_admin:portfolio_test_only@127.0.0.1:55438/portfolio_test?schema=public"
const pool = new Pool({ connectionString: databaseUrl })

function legacyHash(password: string): string {
  const saltHex = "00112233445566778899aabbccddeeff"
  return `${saltHex}:${createHash("sha256")
    .update(Buffer.concat([Buffer.from(password), Buffer.from(saltHex, "hex")]))
    .digest("hex")}`
}

async function seedLegacyOwner() {
  await pool.query(`
    truncate table
      "AuthThrottle", "BenchmarkDefinition", "FxObservation", "MarketObservation",
      "DividendEvent", "Trade", "CapitalFlow", "Setting", "User"
    restart identity cascade
  `)
  await pool.query(`
    insert into "User" (id, username, "passwordHash", "passwordScheme", "displayName")
    values ('owner-1', 'owner', $1, 'LEGACY_SHA256', 'Owner')
  `, [legacyHash("correct-password")])
}

test.describe.configure({ mode: "serial" })

test.beforeEach(seedLegacyOwner)
test.afterAll(async () => pool.end())

test("login lifecycle resists enumeration, upgrades legacy password, and revokes copied sessions", async ({ request, baseURL }) => {
  const absent = await request.post("/api/auth/login", {
    data: { username: "missing", password: "guess" },
    headers: { "x-real-ip": "203.0.113.10" },
  })
  const wrong = await request.post("/api/auth/login", {
    data: { username: "owner", password: "guess" },
    headers: { "x-real-ip": "203.0.113.10" },
  })
  expect(absent.status()).toBe(401)
  expect(wrong.status()).toBe(401)
  expect(await absent.json()).toEqual(await wrong.json())

  const login = await request.post("/api/auth/login", {
    data: { username: " OWNER ", password: "correct-password" },
    headers: { "x-real-ip": "203.0.113.11" },
  })
  expect(login.status()).toBe(200)
  expect(login.headers()["set-cookie"]).toContain("HttpOnly")
  expect(login.headers()["set-cookie"]).toContain("SameSite=lax")
  const copiedCookie = login.headers()["set-cookie"].split(";", 1)[0]
  const copiedSession = await playwrightRequest.newContext({
    baseURL,
    extraHTTPHeaders: { cookie: copiedCookie },
  })

  const me = await request.get("/api/auth/me")
  expect(me.status()).toBe(200)
  expect(await me.json()).toMatchObject({ userId: "owner-1", username: "owner" })

  const stored = await pool.query(`select "passwordScheme"::text as scheme, "passwordHash" as hash from "User" where id = 'owner-1'`)
  expect(stored.rows[0].scheme).toBe("ARGON2ID")
  expect(stored.rows[0].hash).toMatch(/^\$argon2id\$/)

  try {
    const logout = await request.post("/api/auth/logout")
    expect(logout.status()).toBe(200)
    expect((await request.get("/api/auth/me")).status()).toBe(401)
    expect((await copiedSession.get("/api/auth/me")).status()).toBe(401)
    expect((await copiedSession.get("/api")).status()).toBe(401)
    expect((await copiedSession.get("/api/exchange-rate")).status()).toBe(404)
  } finally {
    await copiedSession.dispose()
  }
})

test("registration, spoofed headers, and repeated failures stay outside the trust boundary", async ({ baseURL }) => {
  const isolated: APIRequestContext = await playwrightRequest.newContext({ baseURL })
  try {
    const registration = await isolated.post("/api/auth/register", {
      data: { username: "attacker", password: "attacker-password" },
    })
    expect(registration.status()).toBe(404)

    const spoof = await isolated.patch("/api/auth/profile", {
      headers: { "x-user-id": "owner-1", "x-user-username": "owner" },
      data: { displayName: "Attacker" },
    })
    expect(spoof.status()).toBe(401)

    const validLogin = await isolated.post("/api/auth/login", {
      data: { username: "owner", password: "correct-password" },
      headers: { "x-real-ip": "203.0.113.21" },
    })
    expect(validLogin.status()).toBe(200)

    const renamed = await isolated.patch("/api/auth/profile", {
      data: { username: "owner_renamed" },
    })
    expect(renamed.status()).toBe(200)
    expect(renamed.headers()["set-cookie"]).toBeUndefined()

    for (let attempt = 0; attempt < 3; attempt += 1) {
      const failedPassword = await isolated.patch("/api/auth/password", {
        data: { currentPassword: "wrong", newPassword: "new-password" },
        headers: { "x-real-ip": "203.0.113.22" },
      })
      expect(failedPassword.status()).toBe(401)
    }
    const blockedPassword = await isolated.patch("/api/auth/password", {
      data: { currentPassword: "correct-password", newPassword: "new-password" },
      headers: { "x-real-ip": "203.0.113.22" },
    })
    expect(blockedPassword.status()).toBe(429)

    for (let attempt = 0; attempt < 3; attempt += 1) {
      const failed = await isolated.post("/api/auth/login", {
        data: { username: "owner", password: "wrong" },
        headers: { "x-real-ip": "203.0.113.20" },
      })
      expect(failed.status()).toBe(401)
    }
    const blocked = await isolated.post("/api/auth/login", {
      data: { username: "owner", password: "correct-password" },
      headers: { "x-real-ip": "203.0.113.20" },
    })
    expect(blocked.status()).toBe(429)
    expect(Number(blocked.headers()["retry-after"])).toBeGreaterThan(0)

    const count = await pool.query(`select count(*)::int as count from "User"`)
    expect(count.rows[0].count).toBe(1)
  } finally {
    await isolated.dispose()
  }
})

test("a cross-site form cannot establish a login session", async ({ page }) => {
  await page.route("https://attacker.example/**", async (route) => route.fulfill({
    contentType: "text/html",
    body: `
      <form id="csrf" method="post" enctype="text/plain"
            action="http://127.0.0.1:3015/api/auth/login">
        <input name='{"username":"owner","password":"correct-password","padding":"' value='"}' />
        <button type="submit">submit</button>
      </form>
    `,
  }))
  await page.goto("https://attacker.example/")

  const [navigation] = await Promise.all([
    page.waitForNavigation(),
    page.click("button[type=submit]"),
  ])

  expect(navigation?.status()).toBe(403)
  const cookies = await page.context().cookies("http://127.0.0.1:3015")
  expect(cookies.some((cookie) => cookie.name === "portfolio_session")).toBe(false)
})
