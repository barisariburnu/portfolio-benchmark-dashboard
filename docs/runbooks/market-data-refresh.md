# Market Data Refresh Operations

The dashboard stores dated market and USD/TRY observations in PostgreSQL before calculating any
portfolio value. A provider response is never used as an untracked, in-memory financial fallback.

## Refresh policy

- An authenticated portfolio or timeseries read discovers the owner's traded, dividend, and
  benchmark symbols, then requests coverage from the earliest source event through the valuation
  date.
- Historical ranges with retained source coverage are reused. A current valuation refreshes each
  Yahoo Finance symbol and USD/TRY at most once per UTC day.
- Identical concurrent refreshes share one in-flight operation. Writes use unique
  `(symbol, marketDate, source)` or `(pair, marketDate, source)` keys.
- Revised non-null prices replace prior values. An omitted raw or adjusted price cannot erase a
  retained non-null value. Provider, empty-response, and persistence failures are isolated by
  symbol/pair and do not delete observations.
- Calculations retain the ten-day selection rule: an event uses the same or next trading day; a
  valuation uses the same or prior trading day. Missing permitted data is reported explicitly and
  is never replaced with zero or a hard-coded FX rate.

## Inspect retained coverage

Run the following read-only queries through the loopback-only PostgreSQL connection or an SSH
tunnel. Do not place credentials in shell history or incident notes.

```sql
select symbol, source, count(*) as rows,
       min("marketDate") as first_date, max("marketDate") as last_date,
       max("fetchedAt") as last_fetch,
       count(*) filter (where "closeUSD" is null) as missing_close,
       count(*) filter (where "adjustedCloseUSD" is null) as missing_adjusted
from "MarketObservation"
group by symbol, source
order by symbol, source;

select pair, source, count(*) as rows,
       min("marketDate") as first_date, max("marketDate") as last_date,
       max("fetchedAt") as last_fetch
from "FxObservation"
group by pair, source
order by pair, source;
```

For one incident, query only the named subject and requested ten-day window. Compare
`marketDate`, `source`, `freshness`, and `fetchedAt`; never infer a missing value from a row count
alone.

## Diagnose provider failures

1. Record UTC time, route, valuation date, the sanitized `qualityIssues` response, container/image
   ID, and observation coverage. Do not record cookies, passwords, database URLs, or raw provider
   responses.
2. Confirm application and database health first. A persistence failure and an upstream failure
   have different remedies.
3. From the application container, verify DNS/TLS reachability to the configured provider without
   printing secrets. Do not introduce an alternate hard-coded price or FX source during diagnosis.
4. Check whether permitted retained rows exist. If they do, the calculation should continue even
   when refresh fails. If it does not, preserve the failing response and treat it as a defect.
5. If the named date is today, remember that an event requires the same or next trading day. A
   market close that has not happened yet is genuinely unavailable; do not backdate the user's
   event or fabricate a quote.

## Safe retry

- A failed or empty provider request does not advance `fetchedAt`; repeat the authenticated
  portfolio/timeseries read after upstream recovery. The failed subject will be eligible again.
- A successful current-day fetch is intentionally reused. If it is merely delayed, wait for the
  next UTC-day refresh. Do not delete rows or edit `fetchedAt` to force a retry.
- If a same-day refetch is operationally unavoidable, first create and checksum a PostgreSQL dump,
  reproduce in a disposable restore, and deploy a reviewed code/config change. Never use ad-hoc
  `DELETE`, `TRUNCATE`, `db push`, or a hard-coded numeric fallback in production.
- After retry, compare counts, maximum `fetchedAt`, benchmark order, portfolio/dividend totals, and
  the response body. A second same-day read must be byte-equivalent and must not advance fetch
  timestamps.

