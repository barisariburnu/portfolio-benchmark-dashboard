import { expect, test } from "@playwright/test"

import { loginPortfolioOwner, seedPortfolioOwner } from "./portfolio-fixture"

test.beforeEach(seedPortfolioOwner)

test("headline values can be identified inside ten seconds", async ({ page }) => {
  const started = Date.now()
  await loginPortfolioOwner(page)
  await expect(page.getByRole("heading", { name: "Güncel Portföy" })).toBeVisible()
  await expect(page.getByRole("heading", { name: "Net Katkı" })).toBeVisible()
  await expect(page.getByRole("heading", { name: "Toplam Temettü" })).toBeVisible()
  await expect(page.getByText(/Portföy farkı/)).toBeVisible()
  expect(Date.now() - started).toBeLessThan(10_000)
})

test("expected benchmark mutation errors stay inside the manager", async ({ page }) => {
  await page.route("**/api/benchmarks", async (route) => {
    if (route.request().method() !== "POST") return route.continue()
    await route.fulfill({
      contentType: "application/json",
      status: 409,
      body: JSON.stringify({
        error: {
          code: "BENCHMARK_CONFLICT",
          message: "SPY zaten benchmark listenizde.",
          retryable: false,
        },
      }),
    })
  })
  await loginPortfolioOwner(page)
  await page.getByRole("tab", { name: "Benchmark" }).click()
  await page.getByRole("button", { name: "Benchmarkları Yönet" }).click()
  await page.getByLabel("Benchmark sembolü").fill("spy")
  await page.getByRole("button", { name: "Ekle" }).click()

  await expect(page.getByRole("alert")).toContainText("SPY zaten benchmark listenizde.")
  await expect(page.getByRole("dialog", { name: "Benchmarkları Yönet" })).toBeVisible()
})
