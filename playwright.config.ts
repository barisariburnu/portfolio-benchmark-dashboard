import { defineConfig } from "@playwright/test"

const databaseUrl = process.env.TEST_DATABASE_URL
  ?? "postgresql://portfolio_test_admin:portfolio_test_only@127.0.0.1:55438/portfolio_test?schema=public"

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: "line",
  use: {
    baseURL: "http://127.0.0.1:3015",
  },
  webServer: {
    command: "npx next dev -p 3015 -H 127.0.0.1",
    url: "http://127.0.0.1:3015/login",
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      DATABASE_URL: databaseUrl,
      JWT_SECRET: "0123456789abcdef0123456789abcdef",
      APP_PUBLIC_ORIGIN: "http://127.0.0.1:3015",
      ALLOW_REGISTRATION: "false",
      AUTH_RATE_LIMIT_MAX_FAILURES: "3",
      AUTH_RATE_LIMIT_WINDOW_SECONDS: "60",
      AUTH_RATE_LIMIT_BLOCK_SECONDS: "120",
      SESSION_TTL_SECONDS: "600",
    },
  },
})
