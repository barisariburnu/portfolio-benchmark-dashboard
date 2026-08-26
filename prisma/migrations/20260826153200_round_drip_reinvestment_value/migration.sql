-- Dividend net cash is stored at money scale while price and quantity use finer scales.
-- Reconcile at the declared six-decimal money boundary.
ALTER TABLE "DividendEvent"
  DROP CONSTRAINT "DividendEvent_drip_net_reconcile";

ALTER TABLE "DividendEvent"
  ADD CONSTRAINT "DividendEvent_drip_net_reconcile" CHECK (
    "kind" = 'CASH'
    OR round("reinvestmentPriceUSD" * "reinvestedQuantity", 6) = "netUSD"
  );
