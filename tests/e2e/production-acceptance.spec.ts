import { mkdirSync } from "node:fs"
import path from "node:path"

import { expect, test, type Page } from "@playwright/test"

const productionEnvironment = {
  baseUrl: process.env.PORTFOLIO_BASE_URL,
  username: process.env.PORTFOLIO_USERNAME,
  password: process.env.PORTFOLIO_PASSWORD,
}
const hasProductionEnvironment = Object.values(productionEnvironment).every(Boolean)
const evidenceDirectory = path.resolve(".artifacts/production-acceptance/screenshots")

test.skip(
  !hasProductionEnvironment,
  "PORTFOLIO_BASE_URL, PORTFOLIO_USERNAME, and PORTFOLIO_PASSWORD are required.",
)

async function assertNoLoadingOrCurrencyLeak(page: Page) {
  await expect(page.getByText("Veri kalitesi notu")).toHaveCount(0)
  await expect(page.getByText("Veriler yüklenemedi")).toHaveCount(0)
  await expect(page.getByText("Benchmark listesi yüklenemedi.")).toHaveCount(0)
  await expect(page.getByText("Veriler hazırlanıyor")).toHaveCount(0)
  await expect(page.locator('[data-slot="skeleton"]')).toHaveCount(0)
  await expect(page.locator("body")).not.toContainText("TRY")

  await expect.poll(
    () => page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0)
}

async function authenticate(page: Page) {
  await page.goto("/login")
  await page.getByLabel("Kullanıcı adı").fill(productionEnvironment.username!)
  await page.getByLabel("Şifre").fill(productionEnvironment.password!)
  await Promise.all([
    page.waitForURL((url) => url.pathname === "/"),
    page.getByRole("button", { name: /giriş/i }).click(),
  ])
}

test("captures loaded read-only production acceptance views", async ({ page }, testInfo) => {
  mkdirSync(evidenceDirectory, { recursive: true })
  const exchangeRateRequests: string[] = []
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/api/exchange-rate") {
      exchangeRateRequests.push(request.url())
    }
  })

  await authenticate(page)

  await expect(page.getByRole("heading", { name: "Güncel Portföy" })).toBeVisible()
  await expect(page.getByRole("heading", { name: "Toplam Temettü" })).toBeVisible()
  const performanceChart = page.locator("[data-chart]").first()
  await expect(performanceChart).toBeVisible()
  await expect(performanceChart.locator(".recharts-surface")).toBeVisible()
  await assertNoLoadingOrCurrencyLeak(page)
  await page.getByRole("heading", { name: "Portföy Özeti", exact: true }).hover()
  await expect(performanceChart.locator(".recharts-tooltip-wrapper")).toBeHidden()
  await page.screenshot({
    path: path.join(evidenceDirectory, `overview-${testInfo.project.name}.png`),
    fullPage: true,
  })

  await page.getByRole("tab", { name: "Varlıklar" }).click()
  await expect(page.getByRole("heading", { name: "Açık Varlıklar" })).toBeVisible()
  await assertNoLoadingOrCurrencyLeak(page)
  await page.screenshot({
    path: path.join(evidenceDirectory, `holdings-${testInfo.project.name}.png`),
    fullPage: true,
  })

  await page.getByRole("tab", { name: "Benchmark" }).click()
  await expect(page.getByRole("heading", { name: "Saf Alternatifler", exact: true })).toBeVisible()
  await expect(page.getByText("Veriler hazırlanıyor")).toHaveCount(0)
  await page.getByRole("button", { name: "Benchmarkları Yönet" }).click()
  const managerDialog = page.getByRole("dialog", { name: "Benchmarkları Yönet" })
  await expect(managerDialog).toBeVisible()
  await expect(managerDialog.getByText("Benchmarklar yükleniyor.")).toHaveCount(0)
  await expect(
    managerDialog.getByRole("list", { name: "Benchmark sırası" })
      .or(managerDialog.getByText("Benchmark yok", { exact: true })),
  ).toBeVisible()
  await expect(managerDialog.getByRole("alert")).toHaveCount(0)
  await assertNoLoadingOrCurrencyLeak(page)
  await page.screenshot({
    path: path.join(evidenceDirectory, `benchmark-manager-${testInfo.project.name}.png`),
    fullPage: false,
  })

  expect(exchangeRateRequests).toEqual([])
})
