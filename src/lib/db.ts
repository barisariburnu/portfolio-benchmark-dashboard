import { PrismaPg } from "@prisma/adapter-pg"
import { PrismaClient } from "@prisma/client"
import { Pool } from "pg"

import { getEnvironment } from "./env"

const environment = getEnvironment()

const globalForDatabase = globalThis as unknown as {
  portfolioDb?: PrismaClient
  portfolioDbPool?: Pool
}

export const dbPool = globalForDatabase.portfolioDbPool ?? new Pool({
  connectionString: environment.databaseUrl,
  max: environment.databasePoolMax,
  connectionTimeoutMillis: environment.databaseConnectionTimeoutMs,
  idleTimeoutMillis: environment.databaseIdleTimeoutMs,
  allowExitOnIdle: environment.nodeEnv !== "production",
  application_name: "portfolio-benchmark-dashboard",
  options: "-c statement_timeout=30000 -c idle_in_transaction_session_timeout=30000",
})

const adapter = new PrismaPg(dbPool)

export const db = globalForDatabase.portfolioDb ?? new PrismaClient({
  adapter,
  log: environment.nodeEnv === "development" ? ["warn", "error"] : ["error"],
})

if (environment.nodeEnv !== "production") {
  globalForDatabase.portfolioDb = db
  globalForDatabase.portfolioDbPool = dbPool
}
