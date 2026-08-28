import { defineConfig } from "@playwright/test"

const portfolioBaseUrl = process.env.PORTFOLIO_BASE_URL

export default defineConfig({
  testDir: "./tests/e2e",
  testMatch: "production-acceptance.spec.ts",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 120_000,
  expect: {
    timeout: 30_000,
  },
  reporter: "line",
  outputDir: ".artifacts/production-acceptance/playwright-results",
  projects: [
    {
      name: "desktop",
      use: {
        browserName: "chromium",
        deviceScaleFactor: 1,
        viewport: { width: 1440, height: 900 },
      },
    },
    {
      name: "mobile",
      use: {
        browserName: "chromium",
        deviceScaleFactor: 1,
        hasTouch: true,
        isMobile: true,
        viewport: { width: 390, height: 844 },
      },
    },
  ],
  use: {
    baseURL: portfolioBaseUrl ?? "http://127.0.0.1:9",
    screenshot: "off",
    trace: "off",
    video: "off",
  },
})
