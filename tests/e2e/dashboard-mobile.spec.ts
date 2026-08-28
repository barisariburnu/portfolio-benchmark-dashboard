import { expect, test } from "@playwright/test"

import { loginPortfolioOwner, seedPortfolioOwner } from "./portfolio-fixture"

test.describe.configure({ mode: "serial" })
test.beforeEach(seedPortfolioOwner)

test("390px dashboard has no page overflow and uses a drawer for event entry", async ({ page }, testInfo) => {
  await loginPortfolioOwner(page)
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow).toBeLessThanOrEqual(0)
  await page.getByRole("button", { name: "İşlem Ekle" }).click()
  await expect(page.getByRole("dialog", { name: "Yeni İşlem" })).toBeVisible()
  await expect(page.getByLabel("USD katkı")).toBeVisible()
  await page.keyboard.press("Escape")
  await page.getByRole("radio", { name: "Getiri" }).click()
  await expect(page.getByRole("radio", { name: "Getiri" })).toHaveAttribute("aria-checked", "true")
  await page.getByRole("radio", { name: "6A" }).click()
  await expect(page.getByRole("radio", { name: "6A" })).toHaveAttribute("aria-checked", "true")
  await page.getByRole("radio", { name: "Değer" }).click()
  await page.getByRole("radio", { name: "Tümü" }).click()
  await page.evaluate(() => scrollTo(0, 0))
  await page.screenshot({ path: testInfo.outputPath("dashboard-mobile-390x844.png"), fullPage: false })
  await page.getByRole("tab", { name: "Temettüler" }).click()
  await expect(page.getByRole("heading", { name: "Temettü Geliri" })).toBeVisible()
  await page.getByRole("tab", { name: "İşlemler" }).click()
  await expect(page.getByRole("button", { name: /iptal et/i }).first()).toBeVisible()
  await expect(page.getByText(/tersle|terslendi|tersleme/i)).toHaveCount(0)
})

test("390px performance failure retries its own region without horizontal overflow", async ({ page }) => {
  let seriesRequests = 0
  await page.route("**/api/portfolio/timeseries", async (route) => {
    seriesRequests += 1
    if (seriesRequests > 2) {
      await route.continue()
      return
    }
    await route.fulfill({
      contentType: "application/json",
      status: 503,
      body: JSON.stringify({ error: "Performans serisi geçici olarak yüklenemedi." }),
    })
  })

  await loginPortfolioOwner(page)

  await expect(page.getByText("Performans serisi geçici olarak yüklenemedi.")).toBeVisible()
  await page.getByRole("button", { name: "Yeniden Dene" }).click()
  await expect(page.locator(".recharts-surface")).toBeVisible()
  expect(seriesRequests).toBe(3)
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow).toBeLessThanOrEqual(0)
})

test("390px benchmark manager exposes touch move controls without overflow", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile-390", "390px-specific benchmark coverage")

  await loginPortfolioOwner(page)
  await page.getByRole("tab", { name: "Benchmark" }).click()
  await page.getByRole("button", { name: "Benchmarkları Yönet" }).click()
  await expect(page.getByRole("dialog", { name: "Benchmarkları Yönet" })).toBeVisible()
  await page.getByLabel("Benchmark sembolü").fill("qqq")
  await page.getByRole("button", { name: "Ekle" }).click()
  await expect(page.getByRole("button", { name: "QQQ yukarı taşı" })).toBeEnabled()
  await page.getByRole("button", { name: "QQQ yukarı taşı" }).click()
  await expect(page.getByRole("listitem").first()).toContainText("QQQ")

  const overflow = await page.evaluate(() => (
    document.documentElement.scrollWidth - document.documentElement.clientWidth
  ))
  expect(overflow).toBeLessThanOrEqual(0)
  const dialogBox = await page.getByRole("dialog", { name: "Benchmarkları Yönet" }).boundingBox()
  expect(dialogBox?.width ?? 391).toBeLessThanOrEqual(390)
})
