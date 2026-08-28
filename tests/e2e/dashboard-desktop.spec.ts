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
  await page.getByRole("tab", { name: "İşlemler" }).click()
  await expect(page.getByRole("button", { name: /iptal et/i }).first()).toBeVisible()
  await expect(page.getByText(/tersle|terslendi|tersleme/i)).toHaveCount(0)
})

test("initial load keeps the real dashboard usable when one configured benchmark is unavailable", async ({ page }) => {
  await page.route("**/api/portfolio", async (route) => {
    const response = await route.fetch()
    const body = await response.json()
    const issue = {
      code: "UNSUPPORTED_TOTAL_RETURN",
      message: `No permitted observation is available for MISSING on ${body.asOf}`,
      requestedDate: body.asOf,
      symbol: "MISSING",
    }
    await route.fulfill({
      response,
      json: {
        ...body,
        benchmarks: [{
          id: "benchmark-missing",
          status: "unavailable",
          symbol: "MISSING",
          displayName: "Missing benchmark",
          method: "pure-adjusted-close",
          qualityIssues: [issue],
        }, ...body.benchmarks],
        qualityIssues: [...body.qualityIssues, issue],
      },
    })
  })
  await page.route("**/api/portfolio/timeseries", async (route) => {
    const response = await route.fetch()
    const body = await response.json()
    const requestedDate = body.points[0]?.marketDate ?? "2026-01-02"
    const issue = {
      code: "UNSUPPORTED_TOTAL_RETURN",
      message: `No permitted observation is available for MISSING on ${requestedDate}`,
      requestedDate,
      symbol: "MISSING",
    }
    await route.fulfill({
      response,
      json: {
        ...body,
        points: body.points.map((point: Record<string, unknown> & { benchmarks: object }) => ({
          ...point,
          benchmarks: {
            MISSING: {
              status: "unavailable",
              reason: "Required observation is unavailable",
              qualityIssues: [issue],
            },
            ...point.benchmarks,
          },
        })),
        benchmarkTwrs: {
          MISSING: { status: "unavailable", reason: "missing observations" },
          ...body.benchmarkTwrs,
        },
        qualityIssues: [issue, ...body.qualityIssues],
      },
    })
  })

  await loginPortfolioOwner(page)

  await expect(page.getByRole("heading", { name: "Güncel Portföy" })).toBeVisible()
  await expect(page.getByRole("heading", { name: "MISSING Saf Alternatif" })).toBeVisible()
  await expect(page.getByText(/MISSING için .* düzeltilmiş toplam getiri verisi bulunamadı/).first())
    .toBeVisible()
  await expect(page.getByText("Veriler yüklenemedi")).toHaveCount(0)
  await expect(page.getByRole("button", { name: "Benchmark KPI verisini yeniden dene" })).toBeVisible()
  await expect(page.getByRole("button", { name: "Performans verisini yeniden dene" })).toBeVisible()

  await page.getByRole("tab", { name: "Benchmark" }).click()
  await expect(page.getByRole("button", { name: "Benchmark tablosu verisini yeniden dene" })).toBeVisible()
  const unavailableRow = page.getByRole("row").filter({ hasText: "MISSING" })
  await expect(unavailableRow).toContainText("Missing benchmark")
  await expect(unavailableRow).toContainText(/düzeltilmiş toplam getiri verisi bulunamadı/)
})

test("desktop error state names a missing instrument and date without a fabricated value", async ({ page }) => {
  let portfolioRequests = 0
  await page.route("**/api/portfolio", async (route) => {
    portfolioRequests += 1
    if (portfolioRequests > 2) {
      await route.continue()
      return
    }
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

  await expect(page.getByText("Veriler yüklenemedi")).toBeVisible()
  await expect(page.getByText(/BALI için 3 Ocak 2025 tarihinde/)).toBeVisible()
  await expect(page.getByText("Veri kaynağını kontrol edip yeniden deneyin.")).toBeVisible()
  await expect(page.getByText(/^\$?0(?:[.,]0+)?$/)).toHaveCount(0)
  await page.getByRole("button", { name: "Yeniden Dene" }).click()
  await expect(page.getByRole("heading", { name: "Portföy Özeti" })).toBeVisible()
  expect(portfolioRequests).toBe(3)
})

test("desktop manager supports pointer order and a durable empty configuration", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "Desktop pointer-specific benchmark coverage")

  await loginPortfolioOwner(page)
  await page.getByRole("tab", { name: "Benchmark" }).click()
  await page.getByRole("button", { name: "Benchmarkları Yönet" }).click()
  await page.getByLabel("Benchmark sembolü").fill("qqq")
  await page.getByRole("button", { name: "Ekle" }).click()
  await expect(page.getByRole("listitem")).toHaveCount(2)

  const from = await page.getByRole("button", { name: "QQQ sürükle" }).boundingBox()
  const to = await page.getByRole("button", { name: "SPY sürükle" }).boundingBox()
  expect(from).not.toBeNull()
  expect(to).not.toBeNull()
  if (from && to) {
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
    await page.mouse.down()
    await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 8 })
    await page.mouse.up()
  }
  await expect(page.getByRole("listitem").first()).toContainText("QQQ")

  await page.keyboard.press("Escape")
  const rows = page.getByRole("table").getByRole("row")
  await expect(rows.nth(1)).toContainText("QQQ")
  await expect(rows.nth(2)).toContainText("SPY")
  await expect(page.getByText("Grafik serileri: Portföy, QQQ, SPY.")).toHaveCount(1)

  await page.getByRole("button", { name: "Benchmarkları Yönet" }).click()
  await page.getByRole("button", { name: "QQQ kaldır" }).click()
  await page.getByRole("button", { name: "Kaldır", exact: true }).click()
  await expect(page.getByRole("button", { name: "QQQ kaldır" })).toHaveCount(0)
  await page.getByRole("button", { name: "SPY kaldır" }).click()
  await page.getByRole("button", { name: "Kaldır", exact: true }).click()
  await expect(page.getByText("Benchmark karşılaştırması isteğe bağlıdır.").last()).toBeVisible()
  await page.getByRole("dialog", { name: "Benchmarkları Yönet" })
    .getByRole("button", { name: "Close" })
    .click()
  await expect(page.getByRole("dialog", { name: "Benchmarkları Yönet" })).toBeHidden()
  await expect(
    page.getByLabel("Benchmark", { exact: true })
      .getByText("Benchmark karşılaştırması isteğe bağlıdır."),
  ).toBeVisible()
  await expect(page.getByText("Grafik serileri: Portföy.")).toHaveCount(1)

  await page.reload()
  await expect(page.getByText("Benchmark seçilmedi")).toBeVisible()
  await page.getByRole("tab", { name: "Benchmark" }).click()
  await expect(page.getByText("Benchmark karşılaştırması isteğe bağlıdır.")).toBeVisible()
})
