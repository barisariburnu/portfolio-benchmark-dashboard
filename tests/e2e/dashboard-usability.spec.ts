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
