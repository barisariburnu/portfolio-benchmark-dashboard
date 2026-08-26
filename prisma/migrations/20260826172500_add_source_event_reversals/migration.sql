ALTER TABLE "CapitalFlow"
  ADD COLUMN "reversedAt" TIMESTAMPTZ(3),
  ADD COLUMN "reversalReason" TEXT;

ALTER TABLE "Trade"
  ADD COLUMN "idempotencyKey" TEXT,
  ADD COLUMN "reversedAt" TIMESTAMPTZ(3),
  ADD COLUMN "reversalReason" TEXT;

ALTER TABLE "DividendEvent"
  ADD COLUMN "reversedAt" TIMESTAMPTZ(3),
  ADD COLUMN "reversalReason" TEXT;

CREATE UNIQUE INDEX "Trade_userId_idempotencyKey_key" ON "Trade"("userId", "idempotencyKey");
CREATE INDEX "CapitalFlow_userId_reversedAt_marketDate_idx" ON "CapitalFlow"("userId", "reversedAt", "marketDate");
CREATE INDEX "Trade_userId_reversedAt_marketDate_idx" ON "Trade"("userId", "reversedAt", "marketDate");
CREATE INDEX "DividendEvent_userId_reversedAt_marketDate_idx" ON "DividendEvent"("userId", "reversedAt", "marketDate");
