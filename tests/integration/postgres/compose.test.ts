import { execFileSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { describe, expect, it } from "vitest"

interface ComposePort {
  host_ip?: string
  published?: string
  target?: number
}

function composeConfig(overrides: Record<string, string> = {}) {
  const output = execFileSync("docker", ["compose", "config", "--format", "json"], {
    cwd: resolve("."),
    encoding: "utf8",
    env: {
      ...process.env,
      POSTGRES_DB: "portfolio",
      POSTGRES_ADMIN_USER: "portfolio_admin",
      POSTGRES_ADMIN_PASSWORD: "compose-test-admin-password",
      APP_DATABASE_USER: "portfolio_app",
      APP_DATABASE_PASSWORD: "compose-test-app-password",
      DATABASE_URL: "postgresql://portfolio_app:compose-test-app-password@postgres:5432/portfolio?schema=public",
      JWT_SECRET: "compose-test-jwt-secret-is-at-least-32-bytes",
      APP_PUBLIC_ORIGIN: "https://portfolio.example",
      ...overrides,
    },
  })
  return JSON.parse(output)
}

describe("production Compose security contract", () => {
  it("publishes PostgreSQL and the app on unique loopback-only host ports", () => {
    const config = composeConfig()
    const postgresPort = config.services.postgres.ports[0] as ComposePort
    const appPort = config.services.app.ports[0] as ComposePort

    expect(postgresPort).toMatchObject({ host_ip: "127.0.0.1", published: "55437", target: 5432 })
    expect(appPort).toMatchObject({ host_ip: "127.0.0.1", published: "7505", target: 7505 })
    expect(postgresPort.published).not.toBe(appPort.published)
  })

  it("allows the app bind address to match a private tunnel origin without changing the database bind", () => {
    const config = composeConfig({ APP_HOST_BIND_IP: "10.5.5.26" })

    expect(config.services.app.ports[0].host_ip).toBe("10.5.5.26")
    expect(config.services.postgres.ports[0].host_ip).toBe("127.0.0.1")
  })

  it("uses PostgreSQL persistence, health ordering, and isolated named networks", () => {
    const config = composeConfig()
    const postgres = config.services.postgres
    const app = config.services.app

    expect(postgres.image).toBe("postgres:17-alpine")
    expect(postgres.container_name).toBe("portfolio-benchmark-postgres")
    expect(app.container_name).toBe("portfolio-benchmark-app")
    expect(postgres.healthcheck.test.join(" ")).toContain("pg_isready")
    expect(app.healthcheck.test.join(" ")).toContain("http://127.0.0.1:7505/login")
    expect(config.volumes["portfolio-postgres-data"].name).toBe("portfolio-benchmark-postgres-data")
    expect(postgres.volumes).toEqual(expect.arrayContaining([
      expect.objectContaining({ type: "volume", target: "/var/lib/postgresql/data" }),
      expect.objectContaining({ type: "bind", target: "/docker-entrypoint-initdb.d/10-app-role.sh", read_only: true }),
    ]))
    expect(app.depends_on.postgres.condition).toBe("service_healthy")
    expect(app.environment.DATABASE_URL).toContain("@postgres:5432/")
    expect(app.volumes ?? []).not.toEqual(expect.arrayContaining([
      expect.objectContaining({ target: "/app/data" }),
    ]))
    expect(app.volumes).toEqual(expect.arrayContaining([
      expect.objectContaining({ type: "bind", target: "/backups" }),
    ]))
    expect(app.environment).toMatchObject({ BACKUP_DIR: "/backups", BACKUP_RETENTION_DAYS: "30" })
    expect(config.networks["portfolio-db"].internal).toBe(true)
    expect(config.networks["portfolio-maintenance"].internal).not.toBe(true)
    expect(Object.keys(postgres.networks).sort()).toEqual(["portfolio-db", "portfolio-maintenance"])
    expect(Object.keys(app.networks).sort()).toEqual(["portfolio-db", "portfolio-edge"])
  })

  it("requires secrets and initializes a non-superuser application role", () => {
    const compose = readFileSync(resolve("docker-compose.yml"), "utf8")
    const roleScript = readFileSync(resolve("docker/postgres/init-app-role.sh"), "utf8")

    expect(compose).not.toContain("change-this-secret")
    expect(compose).not.toContain("file:/app/data")
    expect(compose).toMatch(/JWT_SECRET:\s*\$\{JWT_SECRET:\?/)
    expect(compose).toMatch(/APP_PUBLIC_ORIGIN:\s*\$\{APP_PUBLIC_ORIGIN:\?/)
    expect(compose).toMatch(/POSTGRES_PASSWORD:\s*\$\{POSTGRES_ADMIN_PASSWORD:\?/)
    expect(roleScript).toContain("NOSUPERUSER")
    expect(roleScript).toContain("NOCREATEDB")
    expect(roleScript).toContain("NOCREATEROLE")
    expect(roleScript).not.toMatch(/\bSUPERUSER\b(?!.*NO)/)

    const env = { ...process.env }
    for (const key of ["DATABASE_URL", "JWT_SECRET", "APP_PUBLIC_ORIGIN", "POSTGRES_ADMIN_USER", "POSTGRES_ADMIN_PASSWORD", "APP_DATABASE_PASSWORD"]) {
      delete env[key]
    }
    expect(() => execFileSync("docker", ["compose", "config", "--format", "json"], {
      cwd: resolve("."),
      env,
      stdio: "pipe",
    })).toThrow()
  })

  it("keeps HTTPS proxy routing fixed on the loopback application port", () => {
    const caddy = readFileSync(resolve("Caddyfile"), "utf8")
    expect(caddy).toContain("reverse_proxy 127.0.0.1:7505")
    expect(caddy).not.toContain("XTransformPort")
  })

  it("ships the Prisma runtime config required by safe migration deployment", () => {
    const dockerfile = readFileSync(resolve("Dockerfile"), "utf8")
    const entrypoint = readFileSync(resolve("entrypoint.sh"), "utf8")

    const runtimeConfig = readFileSync(resolve("prisma.runtime.config.mjs"), "utf8")

    expect(dockerfile).toContain("COPY --from=builder /app/prisma.runtime.config.mjs ./prisma.runtime.config.mjs")
    expect(runtimeConfig).not.toMatch(/from\s+["']@prisma\/config/)
    expect(entrypoint).toContain("--config=./prisma.runtime.config.mjs")
    expect(entrypoint).toContain("prisma migrate deploy")
    expect(entrypoint).not.toMatch(/prisma\s+db\s+push/)
    expect(entrypoint).not.toContain("accept-data-loss")
    expect(dockerfile).toContain("postgresql17-client")
    expect(dockerfile).toContain("scripts/db-backup.sh scripts/db-restore-smoke.sh")
  })

  it("ships public-port refusal checks and secret-free DBeaver SSH instructions", () => {
    const smoke = readFileSync(resolve("scripts/network-smoke.sh"), "utf8")
    const runbook = readFileSync(resolve("docs/runbooks/postgres-dbeaver.md"), "utf8")

    expect(smoke).toContain("127.0.0.1")
    expect(smoke).toContain("PUBLIC_SERVER_IP")
    expect(smoke).toMatch(/public[\s\S]*refus|refus[\s\S]*public/i)
    expect(runbook).toContain("127.0.0.1")
    expect(runbook).toContain("55437")
    expect(runbook).toMatch(/SSH[\s\S]*Tunnel/i)
    expect(runbook).toContain("portfolio_admin")
    expect(runbook).toContain("portfolio_app")
    expect(runbook).not.toMatch(/password\s*[:=]\s*\S+/i)
  })
})
