import { expect, test } from "@playwright/test"

import { loginPortfolioOwner, seedPortfolioOwner } from "./portfolio-fixture"

test.describe.configure({ mode: "serial" })
test.beforeEach(seedPortfolioOwner)

test("focused desktop overview exposes trusted KPIs, dividend detail, and pure benchmark method", async ({ page }, testInfo) => {
  await loginPortfolioOwner(page)
  await expect(page.getByRole("heading", { name: "Portföy Özeti" })).toBeVisible()
  for (const heading of ["Güncel Portföy", "Net Katkı", "Toplam Temettü", "SPY Saf Alternatif"]) {
    await expect(page.getByRole("heading", { name: heading })).toBeVisible()
  }
  await page.evaluate(() => scrollTo(0, 0))
  await page.screenshot({ path: testInfo.outputPath("dashboard-desktop-1440x900.png"), fullPage: false })
  await page.getByRole("tab", { name: "Temettüler" }).click()
  await expect(page.getByRole("heading", { name: "Temettü Geliri" })).toBeVisible()
  await expect(page.getByText("$13.50").first()).toBeVisible()
  await page.getByRole("tab", { name: "Benchmark" }).click()
  await expect(page.getByRole("heading", { name: "Saf Alternatifler", exact: true })).toBeVisible()
  await expect(page.getByText(/Düzeltilmiş kapanış/)).toBeVisible()
})

test("desktop error state names a missing instrument and date without a fabricated value", async ({ page }) => {
  await page.route("**/api/portfolio", async (route) => {
    await route.fulfill({
      contentType: "application/json",
      status: 422,
      body: JSON.stringify({
        error: "Gerekli piyasa veya kur verisi bulunamadı.",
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

  await expect(page.getByText("Veriler yüklenemedi")).toBeVisible()
  await expect(page.getByText(/BALI için 3 Ocak 2025 tarihinde/)).toBeVisible()
  await expect(page.getByText("Veri kaynağını kontrol edip yeniden deneyin.")).toBeVisible()
  await expect(page.getByText(/^\$?0(?:[.,]0+)?$/)).toHaveCount(0)
})
