import Database from "better-sqlite3"
import { createHash } from "node:crypto"
import { existsSync, unlinkSync } from "node:fs"
import { fileURLToPath } from "node:url"

const outputPath = fileURLToPath(new URL("./legacy-portfolio.db", import.meta.url))
if (existsSync(outputPath)) unlinkSync(outputPath)
const database = new Database(outputPath)

database.exec(`
  pragma foreign_keys = on;

  create table "User" (
    "id" text primary key not null,
    "username" text not null unique,
    "password" text not null,
    "displayName" text,
    "createdAt" datetime not null default current_timestamp,
    "updatedAt" datetime not null
  );

  create table "Setting" (
    "id" text primary key not null,
    "key" text not null,
    "value" text not null,
    "updatedAt" datetime not null,
    "userId" text,
    foreign key ("userId") references "User" ("id") on delete set null on update cascade,
    unique ("key", "userId")
  );

  create table "Transaction" (
    "id" text primary key not null,
    "type" text not null,
    "symbol" text not null,
    "date" datetime not null,
    "price" real not null,
    "quantity" real not null,
    "commission" real not null default 0,
    "notes" text,
    "exchangeRate" real not null default 0,
    "totalUSD" real not null default 0,
    "totalTRY" real not null default 0,
    "createdAt" datetime not null default current_timestamp,
    "updatedAt" datetime not null,
    "userId" text,
    foreign key ("userId") references "User" ("id") on delete set null on update cascade
  );

  create index "Setting_userId_idx" on "Setting" ("userId");
  create index "Transaction_userId_idx" on "Transaction" ("userId");
  create index "Transaction_symbol_idx" on "Transaction" ("symbol");
  create index "Transaction_date_idx" on "Transaction" ("date");
  create index "Transaction_type_idx" on "Transaction" ("type");
`)

const asMillis = (isoDate) => Date.parse(`${isoDate}T12:00:00.000Z`)
const password = "fixture-password"
const saltHex = "00112233445566778899aabbccddeeff"
const passwordHash = createHash("sha256")
  .update(Buffer.concat([Buffer.from(password), Buffer.from(saltHex, "hex")]))
  .digest("hex")
const legacyPassword = `${saltHex}:${passwordHash}`
const createdAt = asMillis("2024-01-01")

database.prepare(`
  insert into "User" ("id", "username", "password", "displayName", "createdAt", "updatedAt")
  values (?, ?, ?, ?, ?, ?)
`).run("legacy-user-1", "fixture-owner", legacyPassword, "Fixture Owner", createdAt, createdAt)

const insertSetting = database.prepare(`
  insert into "Setting" ("id", "key", "value", "updatedAt", "userId")
  values (?, ?, ?, ?, ?)
`)
insertSetting.run("legacy-setting-1", "currency", "USD", createdAt, "legacy-user-1")
insertSetting.run("legacy-setting-2", "benchmarks", "VTI,QQQ", createdAt, "legacy-user-1")
insertSetting.run("legacy-setting-3", "benchmark_symbols", " vti, QQQ, ,vti,GC=F ", createdAt, "legacy-user-1")
insertSetting.run("legacy-setting-4", "benchmark_symbol", "SPY", createdAt, "legacy-user-1")
insertSetting.run("legacy-setting-5", "benchmark_name_VTI", "Total US Market", createdAt, "legacy-user-1")
insertSetting.run("legacy-setting-6", "benchmark_name_QQQ", "Nasdaq 100", createdAt, "legacy-user-1")
insertSetting.run("legacy-setting-7", "benchmark_name_GC=F", "Gold Futures", createdAt, "legacy-user-1")

const insertTransaction = database.prepare(`
  insert into "Transaction" (
    "id", "type", "symbol", "date", "price", "quantity", "commission", "notes",
    "exchangeRate", "totalUSD", "totalTRY", "createdAt", "updatedAt", "userId"
  ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`)

const transactions = [
  ["legacy-buy-1", "BUY", "VTI", "2024-01-02", 100.125, 2.5, 1.25, "Initial contribution", 29.5, 251.5625, 7421.09375],
  ["legacy-drip-1", "DRIP", "VTI", "2024-03-15", 102.456789, 0.123456, 0, "Net dividend reinvested", 32.1, 12.648905, 406.029851],
  ["legacy-cash-1", "DIVIDEND_CASH", "VTI", "2024-06-17", 8.75, 1, 0, "Net cash dividend", 32.7, 8.75, 286.125],
  ["legacy-buy-2", "BUY", "QQQ", "2025-01-03", 401.23456789, 0.333333333333, 0.75, "Fractional buy", 35.25, 134.494856, 4740.943674],
  ["legacy-sell-1", "SELL", "VTI", "2025-02-03", 115.5, 0.5, 0.5, "Partial sale", 35.9, 57.25, 2055.275],
]

for (const [id, type, symbol, date, price, quantity, commission, notes, exchangeRate, totalUSD, totalTRY] of transactions) {
  const timestamp = asMillis(date)
  insertTransaction.run(
    id, type, symbol, timestamp, price, quantity, commission, notes,
    exchangeRate, totalUSD, totalTRY, timestamp, timestamp, "legacy-user-1",
  )
}

database.pragma("wal_checkpoint(TRUNCATE)")
database.close()
