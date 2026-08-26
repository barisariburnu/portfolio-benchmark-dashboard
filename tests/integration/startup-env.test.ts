import { execFileSync } from "node:child_process"
import { resolve } from "node:path"
import { describe, expect, it } from "vitest"

const tsxCli = resolve("node_modules/tsx/dist/cli.mjs")
const register = "import('./src/instrumentation.ts').then((module) => module.register())"

function startupEnvironment(jwtSecret: string | undefined): NodeJS.ProcessEnv {
  const environment: NodeJS.ProcessEnv = {
    ...process.env,
    NODE_ENV: "production",
    DATABASE_URL: "postgresql://app:password@127.0.0.1:55437/portfolio",
    APP_PUBLIC_ORIGIN: "https://portfolio.example",
  }
  if (jwtSecret === undefined) delete environment.JWT_SECRET
  else environment.JWT_SECRET = jwtSecret
  return environment
}

describe("process startup environment gate", () => {
  it("exits before startup when secrets are absent, short, or the known legacy fallback", () => {
    for (const secret of [
      undefined,
      "too-short",
      "portfolio-benchmark-dashboard-secret-key-change-in-production",
    ]) {
      expect(() => execFileSync(process.execPath, [tsxCli, "-e", register], {
        cwd: resolve("."),
        env: startupEnvironment(secret),
        stdio: "pipe",
      })).toThrow()
    }
  })

  it("allows startup with validated PostgreSQL credentials and a random-length secret", () => {
    expect(() => execFileSync(process.execPath, [tsxCli, "-e", register], {
      cwd: resolve("."),
      env: startupEnvironment("0123456789abcdef0123456789abcdef"),
      stdio: "pipe",
    })).not.toThrow()
  })
})
