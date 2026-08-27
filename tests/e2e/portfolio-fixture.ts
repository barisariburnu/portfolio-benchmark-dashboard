import type { Page } from "@playwright/test"
import { Pool } from "pg"

import { hashPassword } from "@/services/auth/password"

const databaseUrl = process.env.TEST_DATABASE_URL
  ?? "postgresql://portfolio_test_admin:portfolio_test_only@127.0.0.1:55438/portfolio_test?schema=public"
const portfolioPool = new Pool({ connectionString: databaseUrl })

export async function seedPortfolioOwner() {
  const passwordHash = await hashPassword("dashboard-test-password")
  await portfolioPool.query(`
    truncate table
      "AuthThrottle", "BenchmarkDefinition", "FxObservation", "MarketObservation",
      "DividendEvent", "Trade", "CapitalFlow", "Setting", "User"
    restart identity cascade
  `)
  await portfolioPool.query(`
    insert into "User" (id, username, "passwordHash", "passwordScheme", "displayName")
    values ('portfolio-owner', 'portfolio_owner', $1, 'ARGON2ID', 'Portfolio Owner')
  `, [passwordHash])
  await portfolioPool.query(`
    insert into "CapitalFlow" (id, "userId", kind, "marketDate", "amountUSD", sequence, "idempotencyKey")
    values ('flow-1', 'portfolio-owner', 'DEPOSIT', '2026-01-02', 1001, 0, 'fixture-deposit-0001');
    insert into "Trade" (id, "userId", kind, symbol, "marketDate", "priceUSD", quantity, "commissionUSD", "capitalFlowId", sequence, "idempotencyKey")
    values ('trade-1', 'portfolio-owner', 'BUY', 'VTI', '2026-01-02', 100, 10, 1, 'flow-1', 1, 'fixture-investment-0001');
    insert into "DividendEvent" (id, "userId", kind, symbol, "marketDate", "grossUSD", "withholdingUSD", "netUSD", sequence, "idempotencyKey")
    values ('dividend-cash-1', 'portfolio-owner', 'CASH', 'VTI', '2026-03-16', 10, 1.5, 8.5, 0, 'fixture-dividend-cash-0001');
    insert into "DividendEvent" (id, "userId", kind, symbol, "marketDate", "grossUSD", "withholdingUSD", "netUSD", "reinvestmentPriceUSD", "reinvestedQuantity", sequence, "idempotencyKey")
    values ('dividend-drip-1', 'portfolio-owner', 'DRIP', 'VTI', '2026-05-15', 5, 0, 5, 100, 0.05, 0, 'fixture-dividend-drip-0001');
    insert into "BenchmarkDefinition" (id, "userId", symbol, "displayName", "sortOrder", "methodologyVersion")
    values ('benchmark-1', 'portfolio-owner', 'SPY', 'S&P 500', 0, 'pure-adjusted-close');

    insert into "MarketObservation" (id, symbol, "marketDate", source, "closeUSD", "adjustedCloseUSD", freshness, "fetchedAt") values
      ('m-vti-1', 'VTI', '2026-01-02', 'yahoo-finance', 100, 100, 'FRESH', now()),
      ('m-vti-mid-1', 'VTI', '2026-03-16', 'yahoo-finance', 103, 103, 'FRESH', now()),
      ('m-vti-mid-2', 'VTI', '2026-05-15', 'yahoo-finance', 105, 105, 'FRESH', now()),
      ('m-vti-2', 'VTI', '2026-08-26', 'yahoo-finance', 110, 110, 'FRESH', now()),
      ('m-schd-1', 'SCHD', '2026-08-26', 'yahoo-finance', 50, 50, 'FRESH', now()),
      ('m-spy-1', 'SPY', '2026-01-02', 'yahoo-finance', 200, 200, 'FRESH', now()),
      ('m-spy-mid-1', 'SPY', '2026-03-16', 'yahoo-finance', 215, 218, 'FRESH', now()),
      ('m-spy-mid-2', 'SPY', '2026-05-15', 'yahoo-finance', 225, 230, 'FRESH', now()),
      ('m-spy-2', 'SPY', '2026-08-26', 'yahoo-finance', 235, 240, 'FRESH', now()),
      ('m-qqq-1', 'QQQ', '2026-01-02', 'yahoo-finance', 300, 300, 'FRESH', now()),
      ('m-qqq-mid-1', 'QQQ', '2026-03-16', 'yahoo-finance', 315, 318, 'FRESH', now()),
      ('m-qqq-mid-2', 'QQQ', '2026-05-15', 'yahoo-finance', 325, 330, 'FRESH', now()),
      ('m-qqq-2', 'QQQ', '2026-08-26', 'yahoo-finance', 340, 350, 'FRESH', now());
    insert into "FxObservation" (id, pair, "marketDate", source, rate, freshness, "fetchedAt") values
      ('fx-1', 'USDTRY', '2026-01-02', 'fixture', 35, 'FRESH', '2026-01-02T18:00:00Z'),
      ('fx-2', 'USDTRY', '2026-03-16', 'fixture', 36, 'FRESH', '2026-03-16T18:00:00Z'),
      ('fx-3', 'USDTRY', '2026-05-15', 'fixture', 37, 'FRESH', '2026-05-15T18:00:00Z'),
      ('fx-4', 'USDTRY', '2026-08-26', 'fixture', 40, 'FRESH', '2026-08-26T18:00:00Z');
  `)
}

export async function loginPortfolioOwner(page: Page) {
  await page.goto("/login")
  await page.getByLabel("Kullanıcı adı").fill("portfolio_owner")
  await page.getByLabel("Şifre").fill("dashboard-test-password")
  await page.getByRole("button", { name: /giriş/i }).click()
  await page.waitForURL("/")
}
