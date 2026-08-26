export interface AppEnvironment {
  nodeEnv: "development" | "test" | "production"
  databaseUrl: string
  databasePoolMax: number
  databaseConnectionTimeoutMs: number
  databaseIdleTimeoutMs: number
  jwtSecret: string
  appPublicOrigin: string | null
  allowRegistration: boolean
  sessionCookieName: string
  sessionTtlSeconds: number
  authRateLimitMaxFailures: number
  authRateLimitWindowSeconds: number
  authRateLimitBlockSeconds: number
  postgresHostPort: number
  postgresTestHostPort: number
  appHostPort: number
}

type EnvironmentSource = Record<string, string | undefined>

function required(source: EnvironmentSource, key: string): string {
  const value = source[key]?.trim()
  if (!value) throw new Error(`${key} is required`)
  return value
}

function integer(
  source: EnvironmentSource,
  key: string,
  fallback: number,
  minimum: number,
  maximum: number,
): number {
  const raw = source[key]?.trim()
  if (!raw) return fallback
  if (!/^\d+$/.test(raw)) throw new Error(`${key} must be an integer`)
  const value = Number(raw)
  if (!Number.isSafeInteger(value) || value < minimum || value > maximum) {
    throw new Error(`${key} must be between ${minimum} and ${maximum}`)
  }
  return value
}

function boolean(source: EnvironmentSource, key: string, fallback: boolean): boolean {
  const raw = source[key]?.trim().toLowerCase()
  if (!raw) return fallback
  if (raw === "true") return true
  if (raw === "false") return false
  throw new Error(`${key} must be true or false`)
}

function databaseUrl(source: EnvironmentSource): string {
  const raw = required(source, "DATABASE_URL")
  let parsed: URL
  try {
    parsed = new URL(raw)
  } catch {
    throw new Error("DATABASE_URL must be a valid PostgreSQL URL")
  }
  if (parsed.protocol !== "postgresql:" && parsed.protocol !== "postgres:") {
    throw new Error("DATABASE_URL must use the PostgreSQL protocol")
  }
  if (!parsed.username || !parsed.password) {
    throw new Error("DATABASE_URL must include database credentials")
  }
  if (!parsed.hostname || !parsed.pathname || parsed.pathname === "/") {
    throw new Error("DATABASE_URL must include a host and database name")
  }
  return raw
}

function jwtSecret(source: EnvironmentSource): string {
  const secret = required(source, "JWT_SECRET")
  if (new TextEncoder().encode(secret).byteLength < 32) {
    throw new Error("JWT_SECRET must contain at least 32 bytes")
  }
  if (/change-this|change-in-production|replace-me|<.+>/i.test(secret)) {
    throw new Error("JWT_SECRET must not be a placeholder value")
  }
  return secret
}

function sessionCookieName(source: EnvironmentSource): string {
  const name = source.SESSION_COOKIE_NAME ?? "portfolio_session"
  // RFC 6265 cookie-name uses the HTTP token character set.
  if (!/^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/.test(name)) {
    throw new Error("SESSION_COOKIE_NAME must be a valid HTTP cookie token")
  }
  return name
}

function appPublicOrigin(
  source: EnvironmentSource,
  nodeEnv: AppEnvironment["nodeEnv"],
): string | null {
  const raw = source.APP_PUBLIC_ORIGIN?.trim()
  if (!raw) {
    if (nodeEnv === "production") throw new Error("APP_PUBLIC_ORIGIN is required in production")
    return null
  }
  let parsed: URL
  try {
    parsed = new URL(raw)
  } catch {
    throw new Error("APP_PUBLIC_ORIGIN must be a valid absolute URL origin")
  }
  if ((parsed.protocol !== "https:" && parsed.protocol !== "http:")
    || parsed.username || parsed.password || parsed.pathname !== "/" || parsed.search || parsed.hash) {
    throw new Error("APP_PUBLIC_ORIGIN must contain only an HTTP(S) origin")
  }
  if (nodeEnv === "production" && parsed.protocol !== "https:") {
    throw new Error("APP_PUBLIC_ORIGIN must use HTTPS in production")
  }
  return parsed.origin
}

export function parseEnvironment(source: EnvironmentSource): AppEnvironment {
  const nodeEnv = source.NODE_ENV ?? "development"
  if (!(["development", "test", "production"] as const).includes(nodeEnv as AppEnvironment["nodeEnv"])) {
    throw new Error("NODE_ENV must be development, test, or production")
  }

  const postgresHostPort = integer(source, "POSTGRES_HOST_PORT", 55437, 1, 65535)
  const postgresTestHostPort = integer(source, "POSTGRES_TEST_HOST_PORT", 55438, 1, 65535)
  const appHostPort = integer(source, "APP_HOST_PORT", 7505, 1, 65535)
  if (new Set([postgresHostPort, postgresTestHostPort, appHostPort]).size !== 3) {
    throw new Error("Application, PostgreSQL, and test ports must be unique; port collision detected")
  }

  return Object.freeze({
    nodeEnv: nodeEnv as AppEnvironment["nodeEnv"],
    databaseUrl: databaseUrl(source),
    databasePoolMax: integer(source, "DATABASE_POOL_MAX", 10, 1, 100),
    databaseConnectionTimeoutMs: integer(source, "DATABASE_CONNECTION_TIMEOUT_MS", 5000, 100, 120_000),
    databaseIdleTimeoutMs: integer(source, "DATABASE_IDLE_TIMEOUT_MS", 60_000, 1000, 3_600_000),
    jwtSecret: jwtSecret(source),
    appPublicOrigin: appPublicOrigin(source, nodeEnv as AppEnvironment["nodeEnv"]),
    allowRegistration: boolean(source, "ALLOW_REGISTRATION", false),
    sessionCookieName: sessionCookieName(source),
    sessionTtlSeconds: integer(source, "SESSION_TTL_SECONDS", 604_800, 300, 31_536_000),
    authRateLimitMaxFailures: integer(source, "AUTH_RATE_LIMIT_MAX_FAILURES", 5, 1, 100),
    authRateLimitWindowSeconds: integer(source, "AUTH_RATE_LIMIT_WINDOW_SECONDS", 900, 1, 86_400),
    authRateLimitBlockSeconds: integer(source, "AUTH_RATE_LIMIT_BLOCK_SECONDS", 900, 1, 86_400),
    postgresHostPort,
    postgresTestHostPort,
    appHostPort,
  })
}

let cachedEnvironment: AppEnvironment | undefined

export function getEnvironment(): AppEnvironment {
  cachedEnvironment ??= parseEnvironment(process.env)
  return cachedEnvironment
}

export function resetEnvironmentCacheForTests(): void {
  cachedEnvironment = undefined
}
