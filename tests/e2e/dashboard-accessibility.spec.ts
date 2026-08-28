import { expect, test } from "@playwright/test"

import { loginPortfolioOwner, seedPortfolioOwner } from "./portfolio-fixture"

test.describe.configure({ mode: "serial" })
test.beforeEach(seedPortfolioOwner)

test("primary journey is keyboard operable with visible, named status", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "keyboard", "Keyboard-specific project")

  await page.goto("/login")
  await page.waitForLoadState("networkidle")
  await page.keyboard.press("Tab")
  await expect(page.getByLabel("Kullanıcı Adı")).toBeFocused()
  await page.keyboard.type("portfolio_owner")
  await page.keyboard.press("Tab")
  await expect(page.getByLabel("Şifre")).toBeFocused()
  await page.keyboard.type("dashboard-test-password")
  await page.keyboard.press("Tab")
  await expect(page.getByRole("button", { name: "Giriş Yap" })).toBeFocused()
  await page.keyboard.press("Enter")
  await page.waitForURL("/")

  const addButton = page.getByRole("button", { name: "İşlem Ekle" })
  for (let step = 0; step < 12 && !(await addButton.evaluate((element) => element === document.activeElement)); step += 1) {
    await page.keyboard.press("Tab")
  }
  await expect(addButton).toBeFocused()
  expect(await addButton.evaluate((element) => getComputedStyle(element).boxShadow)).not.toBe("none")
  const renderedDataDate = await page.getByText(/^Veri tarihi:/).textContent()
  if (!renderedDataDate) throw new Error("Rendered data date is missing")
  const formattedDataDate = renderedDataDate.replace(/^Veri tarihi:\s*/, "")
  await expect(page.getByText(`Güncel · ${formattedDataDate}`, { exact: true }).first()).toBeVisible()
  await page.keyboard.press("Enter")
  await expect(page.getByRole("dialog", { name: "Yeni İşlem" })).toBeVisible()
  await expect(page.getByLabel("İşlem türü")).toBeFocused()
  await page.keyboard.press("Escape")
  await expect(page.getByRole("dialog", { name: "Yeni İşlem" })).toBeHidden()
})

test("reduced-motion preference removes meaningful animation", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "reduced-motion", "Reduced-motion-specific project")

  await loginPortfolioOwner(page)
  expect(await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches)).toBe(true)
  const durations = await page.getByRole("button", { name: "İşlem Ekle" }).evaluate((element) => {
    const style = getComputedStyle(element)
    return { animation: style.animationDuration, transition: style.transitionDuration }
  })
  expect(durations.animation).toMatch(/^(0s|0\.00001s|1e-05s)$/)
  expect(durations.transition).toMatch(/^(0s|0\.00001s|1e-05s)$/)
})

test("benchmark order is operable through a keyboard move control", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "keyboard", "Keyboard-specific project")

  await loginPortfolioOwner(page)
  await page.getByRole("tab", { name: "Benchmark" }).click()
  await page.getByRole("button", { name: "Benchmarkları Yönet" }).click()
  await page.getByLabel("Benchmark sembolü").fill("qqq")
  await page.getByRole("button", { name: "Ekle" }).click()

  const handle = page.getByRole("button", { name: "QQQ sürükle" })
  await expect(handle).toHaveAttribute("aria-roledescription", "sortable")

  const moveUp = page.getByRole("button", { name: "QQQ yukarı taşı" })
  await moveUp.focus()
  await expect(moveUp).toBeFocused()
  await page.keyboard.press("Enter")
  await expect(page.getByRole("listitem").first()).toContainText("QQQ")

  await page.keyboard.press("Escape")
  const rows = page.getByRole("table").getByRole("row")
  await expect(rows.nth(1)).toContainText("QQQ")
  await expect(rows.nth(2)).toContainText("SPY")
  await expect(page.getByText("Grafik serileri: Portföy, QQQ, SPY.")).toHaveCount(1)
})
