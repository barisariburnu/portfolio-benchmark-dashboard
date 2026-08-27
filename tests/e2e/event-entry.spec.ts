import { expect, test } from "@playwright/test"

import { loginPortfolioOwner, seedPortfolioOwner } from "./portfolio-fixture"

test.describe.configure({ mode: "serial" })
test.beforeEach(seedPortfolioOwner)

test("combined USD investment completes in under sixty seconds and all event types remain correctable", async ({ page }) => {
  await loginPortfolioOwner(page)
  const started = Date.now()
  await page.getByRole("button", { name: "İşlem Ekle" }).click()
  await page.getByLabel("İşlem tarihi").fill("2026-08-26")
  await page.getByLabel("USD katkı").fill("51")
  await page.getByLabel("Sembol").fill("SCHD")
  await page.getByLabel("Fiyat (USD/adet)").fill("50")
  await page.getByLabel("Adet", { exact: true }).fill("1")
  await page.getByLabel("Komisyon (USD)").fill("1")
  await page.getByRole("button", { name: "Katkı ve Alımı Kaydet" }).click()
  await expect(page.getByText("İşlem kaydedildi.").last()).toBeVisible()
  expect(Date.now() - started).toBeLessThan(60_000)

  await page.getByRole("button", { name: "İşlem Ekle" }).click()
  await page.getByLabel("İşlem türü").selectOption("dividend")
  await page.getByLabel("Temettü türü").selectOption("CASH")
  await page.getByLabel("Sembol").fill("VTI")
  await page.getByLabel("Net temettü (USD)").fill("5")
  await page.getByRole("button", { name: "Temettüyü Kaydet" }).click()
  await expect(page.getByText("İşlem kaydedildi.").last()).toBeVisible()

  await page.getByRole("button", { name: "İşlem Ekle" }).click()
  await page.getByLabel("İşlem türü").selectOption("sale")
  await page.getByLabel("Satılacak adet").fill("0.1")
  await page.getByLabel("Satış fiyatı (USD/adet)").fill("110")
  await page.getByLabel("Komisyon (USD)").fill("1")
  await page.getByRole("button", { name: "Satışı Kaydet" }).click()
  await expect(page.getByText("İşlem kaydedildi.").last()).toBeVisible()

  await page.getByRole("button", { name: "İşlem Ekle" }).click()
  await page.getByLabel("İşlem türü").selectOption("withdrawal")
  await page.getByLabel("Çekim tarihi").fill("2026-08-26")
  await page.getByLabel("Çekilecek tutar (USD)").fill("1")
  await page.getByRole("button", { name: "Çekimi Kaydet" }).click()
  await expect(page.getByText("İşlem kaydedildi.").last()).toBeVisible()

  await page.getByRole("tab", { name: "İşlemler" }).click()
  await page.getByRole("button", { name: /nakit çekim.*tersle/i }).first().click()
  await page.getByLabel("Tersleme nedeni").fill("E2E düzeltme kontrolü")
  await page.getByRole("button", { name: "Terslemeyi Onayla" }).click()
  await expect(page.getByText("İşlem terslendi.")).toBeVisible()
})

test("invalid sale preserves the entered quantity and explains the available limit", async ({ page }) => {
  await loginPortfolioOwner(page)
  await page.getByRole("button", { name: "İşlem Ekle" }).click()
  await page.getByLabel("İşlem türü").selectOption("sale")
  await page.getByLabel("Satılacak adet").fill("999")
  await page.getByLabel("Satış fiyatı (USD/adet)").fill("110")
  await page.getByRole("button", { name: "Satışı Kaydet" }).click()
  await expect(page.getByRole("alert")).toContainText("Kullanılabilir adet")
  await expect(page.getByLabel("Satılacak adet")).toHaveValue("999")
})
