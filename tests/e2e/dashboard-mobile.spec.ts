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
})

test("390px error state names a missing market date without horizontal overflow", async ({ page }) => {
  await page.route("**/api/portfolio", async (route) => {
    await route.fulfill({
      contentType: "application/json",
      status: 422,
      body: JSON.stringify({
        error: "Gerekli piyasa verisi bulunamadı.",
        qualityIssues: [{
          code: "MISSING_PRICE",
          message: "No permitted observation is available for BALI on 2025-01-03",
          requestedDate: "2025-01-03",
          symbol: "BALI",
        }],
      }),
    })
  })

  await loginPortfolioOwner(page)

  await expect(page.getByText(/BALI için 3 Ocak 2025 tarihinde/)).toBeVisible()
  await expect(page.getByText("Veri kaynağını kontrol edip yeniden deneyin.")).toBeVisible()
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow).toBeLessThanOrEqual(0)
  await expect(page.getByText(/^\$?0(?:[.,]0+)?$/)).toHaveCount(0)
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
