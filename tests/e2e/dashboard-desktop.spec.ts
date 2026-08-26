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
