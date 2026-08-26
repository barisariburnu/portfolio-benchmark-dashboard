-- CreateEnum
CREATE TYPE "PasswordScheme" AS ENUM ('ARGON2ID', 'LEGACY_SHA256');

-- CreateEnum
CREATE TYPE "CapitalFlowKind" AS ENUM ('DEPOSIT', 'WITHDRAWAL');

-- CreateEnum
CREATE TYPE "TradeKind" AS ENUM ('BUY', 'SELL');

-- CreateEnum
CREATE TYPE "DividendKind" AS ENUM ('DRIP', 'CASH');

-- CreateEnum
CREATE TYPE "ObservationFreshness" AS ENUM ('FRESH', 'STALE');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "passwordScheme" "PasswordScheme" NOT NULL DEFAULT 'ARGON2ID',
    "displayName" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Setting" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Setting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CapitalFlow" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" "CapitalFlowKind" NOT NULL,
    "marketDate" DATE NOT NULL,
    "amountUSD" DECIMAL(24,6) NOT NULL,
    "sequence" INTEGER NOT NULL DEFAULT 0,
    "idempotencyKey" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CapitalFlow_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Trade" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" "TradeKind" NOT NULL,
    "symbol" TEXT NOT NULL,
    "marketDate" DATE NOT NULL,
    "priceUSD" DECIMAL(24,8) NOT NULL,
    "quantity" DECIMAL(30,12) NOT NULL,
    "commissionUSD" DECIMAL(24,6) NOT NULL DEFAULT 0,
    "capitalFlowId" TEXT,
    "sequence" INTEGER NOT NULL DEFAULT 0,
    "notes" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Trade_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DividendEvent" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" "DividendKind" NOT NULL,
    "symbol" TEXT NOT NULL,
    "marketDate" DATE NOT NULL,
    "grossUSD" DECIMAL(24,6),
    "withholdingUSD" DECIMAL(24,6),
    "netUSD" DECIMAL(24,6) NOT NULL,
    "reinvestmentPriceUSD" DECIMAL(24,8),
    "reinvestedQuantity" DECIMAL(30,12),
    "sequence" INTEGER NOT NULL DEFAULT 0,
    "idempotencyKey" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DividendEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MarketObservation" (
    "id" TEXT NOT NULL,
    "symbol" TEXT NOT NULL,
    "marketDate" DATE NOT NULL,
    "source" TEXT NOT NULL,
    "closeUSD" DECIMAL(24,8),
    "adjustedCloseUSD" DECIMAL(24,8),
    "freshness" "ObservationFreshness" NOT NULL,
    "fetchedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "MarketObservation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FxObservation" (
    "id" TEXT NOT NULL,
    "pair" TEXT NOT NULL,
    "marketDate" DATE NOT NULL,
    "source" TEXT NOT NULL,
    "rate" DECIMAL(24,8) NOT NULL,
    "freshness" "ObservationFreshness" NOT NULL,
    "fetchedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "FxObservation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BenchmarkDefinition" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "symbol" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "methodologyVersion" TEXT NOT NULL DEFAULT 'pure-adjusted-close',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BenchmarkDefinition_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuthThrottle" (
    "keyHash" TEXT NOT NULL,
    "failedCount" INTEGER NOT NULL DEFAULT 0,
    "windowStartedAt" TIMESTAMPTZ(3) NOT NULL,
    "blockedUntil" TIMESTAMPTZ(3),
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuthThrottle_pkey" PRIMARY KEY ("keyHash")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_username_key" ON "User"("username");

-- CreateIndex
CREATE INDEX "Setting_userId_idx" ON "Setting"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "Setting_userId_key_key" ON "Setting"("userId", "key");

-- CreateIndex
CREATE INDEX "CapitalFlow_userId_marketDate_idx" ON "CapitalFlow"("userId", "marketDate");

-- CreateIndex
CREATE INDEX "CapitalFlow_userId_kind_marketDate_idx" ON "CapitalFlow"("userId", "kind", "marketDate");

-- CreateIndex
CREATE UNIQUE INDEX "CapitalFlow_id_userId_key" ON "CapitalFlow"("id", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "CapitalFlow_userId_idempotencyKey_key" ON "CapitalFlow"("userId", "idempotencyKey");

-- CreateIndex
CREATE UNIQUE INDEX "Trade_capitalFlowId_key" ON "Trade"("capitalFlowId");

-- CreateIndex
CREATE INDEX "Trade_userId_marketDate_idx" ON "Trade"("userId", "marketDate");

-- CreateIndex
CREATE INDEX "Trade_userId_symbol_marketDate_idx" ON "Trade"("userId", "symbol", "marketDate");

-- CreateIndex
CREATE INDEX "Trade_capitalFlowId_userId_idx" ON "Trade"("capitalFlowId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "Trade_capitalFlowId_userId_key" ON "Trade"("capitalFlowId", "userId");

-- CreateIndex
CREATE INDEX "DividendEvent_userId_marketDate_idx" ON "DividendEvent"("userId", "marketDate");

-- CreateIndex
CREATE INDEX "DividendEvent_userId_symbol_marketDate_idx" ON "DividendEvent"("userId", "symbol", "marketDate");

-- CreateIndex
CREATE INDEX "DividendEvent_userId_kind_marketDate_idx" ON "DividendEvent"("userId", "kind", "marketDate");

-- CreateIndex
CREATE UNIQUE INDEX "DividendEvent_userId_idempotencyKey_key" ON "DividendEvent"("userId", "idempotencyKey");

-- CreateIndex
CREATE INDEX "MarketObservation_symbol_marketDate_idx" ON "MarketObservation"("symbol", "marketDate");

-- CreateIndex
CREATE UNIQUE INDEX "MarketObservation_symbol_marketDate_source_key" ON "MarketObservation"("symbol", "marketDate", "source");

-- CreateIndex
CREATE INDEX "FxObservation_pair_marketDate_idx" ON "FxObservation"("pair", "marketDate");

-- CreateIndex
CREATE UNIQUE INDEX "FxObservation_pair_marketDate_source_key" ON "FxObservation"("pair", "marketDate", "source");

-- CreateIndex
CREATE INDEX "BenchmarkDefinition_userId_sortOrder_idx" ON "BenchmarkDefinition"("userId", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "BenchmarkDefinition_userId_symbol_key" ON "BenchmarkDefinition"("userId", "symbol");

-- CreateIndex
CREATE INDEX "AuthThrottle_blockedUntil_idx" ON "AuthThrottle"("blockedUntil");

-- AddForeignKey
ALTER TABLE "Setting" ADD CONSTRAINT "Setting_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CapitalFlow" ADD CONSTRAINT "CapitalFlow_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Trade" ADD CONSTRAINT "Trade_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Trade" ADD CONSTRAINT "Trade_capitalFlowId_userId_fkey" FOREIGN KEY ("capitalFlowId", "userId") REFERENCES "CapitalFlow"("id", "userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DividendEvent" ADD CONSTRAINT "DividendEvent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BenchmarkDefinition" ADD CONSTRAINT "BenchmarkDefinition_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Financial and state invariants that Prisma cannot express in schema.prisma.
ALTER TABLE "CapitalFlow" ADD CONSTRAINT "CapitalFlow_amountUSD_positive" CHECK ("amountUSD" > 0);
ALTER TABLE "CapitalFlow" ADD CONSTRAINT "CapitalFlow_sequence_nonnegative" CHECK ("sequence" >= 0);

ALTER TABLE "Trade" ADD CONSTRAINT "Trade_priceUSD_positive" CHECK ("priceUSD" > 0);
ALTER TABLE "Trade" ADD CONSTRAINT "Trade_quantity_positive" CHECK ("quantity" > 0);
ALTER TABLE "Trade" ADD CONSTRAINT "Trade_commissionUSD_nonnegative" CHECK ("commissionUSD" >= 0);
ALTER TABLE "Trade" ADD CONSTRAINT "Trade_sequence_nonnegative" CHECK ("sequence" >= 0);

ALTER TABLE "DividendEvent" ADD CONSTRAINT "DividendEvent_netUSD_positive" CHECK ("netUSD" > 0);
ALTER TABLE "DividendEvent" ADD CONSTRAINT "DividendEvent_grossUSD_positive" CHECK ("grossUSD" IS NULL OR "grossUSD" > 0);
ALTER TABLE "DividendEvent" ADD CONSTRAINT "DividendEvent_withholdingUSD_nonnegative" CHECK ("withholdingUSD" IS NULL OR "withholdingUSD" >= 0);
ALTER TABLE "DividendEvent" ADD CONSTRAINT "DividendEvent_withholding_requires_gross" CHECK ("withholdingUSD" IS NULL OR "grossUSD" IS NOT NULL);
ALTER TABLE "DividendEvent" ADD CONSTRAINT "DividendEvent_gross_net_reconcile" CHECK (
  "grossUSD" IS NULL OR "withholdingUSD" IS NULL OR "grossUSD" - "withholdingUSD" = "netUSD"
);
ALTER TABLE "DividendEvent" ADD CONSTRAINT "DividendEvent_drip_fields" CHECK (
  ("kind" = 'DRIP' AND "reinvestmentPriceUSD" > 0 AND "reinvestedQuantity" > 0)
  OR ("kind" = 'CASH' AND "reinvestmentPriceUSD" IS NULL AND "reinvestedQuantity" IS NULL)
);
ALTER TABLE "DividendEvent" ADD CONSTRAINT "DividendEvent_drip_net_reconcile" CHECK (
  "kind" = 'CASH' OR "reinvestmentPriceUSD" * "reinvestedQuantity" = "netUSD"
);
ALTER TABLE "DividendEvent" ADD CONSTRAINT "DividendEvent_sequence_nonnegative" CHECK ("sequence" >= 0);

ALTER TABLE "MarketObservation" ADD CONSTRAINT "MarketObservation_has_price" CHECK (
  "closeUSD" IS NOT NULL OR "adjustedCloseUSD" IS NOT NULL
);
ALTER TABLE "MarketObservation" ADD CONSTRAINT "MarketObservation_prices_positive" CHECK (
  ("closeUSD" IS NULL OR "closeUSD" > 0)
  AND ("adjustedCloseUSD" IS NULL OR "adjustedCloseUSD" > 0)
);
ALTER TABLE "FxObservation" ADD CONSTRAINT "FxObservation_rate_positive" CHECK ("rate" > 0);
ALTER TABLE "BenchmarkDefinition" ADD CONSTRAINT "BenchmarkDefinition_methodology_supported" CHECK (
  "methodologyVersion" = 'pure-adjusted-close'
);
ALTER TABLE "AuthThrottle" ADD CONSTRAINT "AuthThrottle_failedCount_nonnegative" CHECK ("failedCount" >= 0);
