# Quickstart Validation: Auditable Market Data Hydration

## Prerequisites

- Node.js 22 and the committed npm lockfile
- Docker Engine with Compose
- An untracked test environment pointing `DATABASE_URL` at the disposable PostgreSQL service
- No live-provider credentials are required; automated tests use deterministic fixtures

## Deterministic development validation

1. Run `npm ci` and `npm run typecheck`.
   Expected: dependencies install from `package-lock.json` and TypeScript reports no errors.
2. Run the focused provider and refresh-policy tests:
   `npm run test:unit -- tests/unit/lib/market-data tests/unit/services/market-data`.
   Expected: raw/adjusted mapping, USD/TRY mapping, once-per-day decisions, provider failures,
   and in-flight request deduplication pass without network access.
3. Run the legacy benchmark normalization test:
   `npm run test:unit -- tests/unit/services/migration/legacy-benchmarks.test.ts`.
   Expected: ordered, duplicate, blank, mixed-case, name, and single-symbol fallback cases pass.
4. Run `docker compose --profile test up -d postgres-test`, apply committed migrations with
   `npm run db:migrate:test`, then run
   `npm run test:postgres -- tests/integration/postgres/observation-refresh-store.test.ts tests/integration/postgres/sqlite-import.test.ts`.
   Expected: conflict updates, concurrent writes, benchmark import, idempotent rerun, and exact
   reconciliation pass.
5. Run `npm run test:contract -- tests/contract/portfolio-route.test.ts`.
   Expected: authenticated success, retained-data continuity, and structured 422 quality responses
   match [the contract](contracts/portfolio-observation-refresh.openapi.yaml).
6. Run `npm run test:contract -- tests/contract/price-fx-routes.test.ts`.
   Expected: provider failures in authenticated price and USD/TRY lookups return no hard-coded or
   invented numeric fallback.
7. Run `npm test`, `npm run lint`, `npm run typecheck`, and `npm run build`.
   Expected: the complete deterministic suite and production build pass with no ignored failures.

## Local end-to-end validation

1. Start from a disposable database containing source events, benchmark definitions, and no market
   observations.
2. Start the application and sign in.
3. Open the dashboard once.
   Expected: the loading state may remain visible during the first hydration, then the real
   portfolio, dividend total, 11 benchmarks, and performance chart appear within 15 seconds.
4. Record market/FX observation counts and maximum `fetchedAt`, then reload the dashboard.
   Expected: the response completes within 2 seconds and same-day counts/fetch timestamps do not
   change.
5. Disable upstream access and reload.
   Expected: retained permitted observations continue to calculate with traceable effective dates.
6. Remove required observations only in the disposable database and reload while upstream access
   remains disabled.
   Expected: the UI identifies the missing symbol/pair and date; it shows no fabricated value.
7. Run `npm run test:e2e:desktop` and `npm run test:e2e:mobile`.
   Expected: both layouts pass without the generic market-or-FX loading error when observations
   are available.

## Production release validation

1. Preserve the frozen SQLite source, current PostgreSQL dump plus checksum, current image ID,
   commit, and rollback commands before applying the new migration.
2. Deploy the versioned benchmark backfill and new application image. Do not run schema push or
   delete any prior backup/volume.
3. Verify the migration creates exactly 11 distinct owned benchmark definitions in saved order and
   a second migration/import attempt creates none.
4. Perform one authenticated `/api/portfolio` read and one timeseries read.
   Expected: both return 200; BALI, SPYI, all benchmark symbols, and USD/TRY have retained dated
   coverage; lifetime/YTD dividends still reconcile.
5. Repeat the reads on the same day.
   Expected: no additional provider retrieval is required and outputs remain byte-equivalent.
6. Run the existing network smoke.
   Expected: the app remains reachable at its private LAN binding through the HTTPS tunnel,
   PostgreSQL remains reachable only through `127.0.0.1:55437`, and the non-loopback DB probe is
   refused.
7. Sign in through desktop and mobile views and inspect holdings, KPI cards, total dividends,
   benchmark table, chart, and quality details.
8. Run backup and restore smoke against the new state and verify the restored fingerprint includes
   benchmark and observation counts.

Rollback remains available through the pre-change dump and previous image. The frozen SQLite copy,
pre-change dump, current dump, and previous image must not be retired during this feature.

## Validation record

### 2026-08-27 — User Story 3 checkpoint

- `npm run test:contract -- tests/contract/portfolio-route.test.ts tests/contract/portfolio-timeseries-route.test.ts`:
  5 files and 27 tests passed, including provider-failure continuity and structured missing-data
  responses.
- `npm run test:components -- tests/components/dashboard/dashboard-shell.test.tsx tests/components/dashboard/data-region-state.test.tsx`:
  11 files and 36 tests passed, including localized instrument/date copy and retry guidance.
- Desktop and mobile Playwright error-state cases passed at 1440×900 and 390×844. Both named the
  missing subject/date, rendered retry guidance, showed no fabricated zero, and had no mobile page
  overflow.
- The transaction correction flow passed after its withdrawal date was fixed to the deterministic
  fixture date, removing dependence on a not-yet-available current-day market close.

### 2026-08-27 — Spec-kit analysis

- Analyzed 21 functional requirements, 10 success criteria, and 46 tasks against Constitution
  1.0.0. Critical issues: 0; requirement/task coverage: 100%.
- Closed the historical-boundary finding by testing and implementing ten-day-aware first/last
  coverage checks. Partial retained ranges now refresh instead of being treated as complete.
- Clarified successful-observation traceability through the inspection queries in
  `docs/runbooks/market-data-refresh.md`; calculation inputs remain fully attributed and
  fallback/stale selections expose their effective dates through quality issues.
- Added a PostgreSQL regression proving a provider row with no adjusted close cannot erase a
  retained adjusted value.

### 2026-08-27 — Full deterministic quality gates

- `npm test`: PASS — 54 files passed, 1 skipped; 207 tests passed, 11 skipped.
- `npm run lint`: PASS — exit 0 with no errors. ESLint reported three existing Next navigation
  warnings in `dashboard-header.tsx`, `profile-dialog.tsx`, and `lib/api/client.ts`; no assertion or
  rule was disabled.
- `npm run typecheck`: PASS — `tsc --noEmit` reported no errors.
- `npm run build`: the first run correctly rejected an absent mandatory `DATABASE_URL`. Repeated
  with the disposable PostgreSQL URL, a build-only 32-byte JWT secret, HTTPS test origin, and
  registration disabled: PASS — Next 16.3.3 compiled, generated 19 static pages, and prepared the
  standalone output.
- `git diff --check`: PASS. Git emitted only the configured Windows LF-to-CRLF notices.

### 2026-08-27 — Code-review remediation

- Same-day refresh decisions now require requested first/last boundary coverage; a prior short
  price or FX lookup cannot suppress the later full portfolio hydration.
- Yahoo refreshes publish only rows containing both raw and adjusted closes, and the PostgreSQL
  refresh store rejects partial rows before any value or retrieval metadata can be relabelled.
- Backup/restore reconciliation now fingerprints benchmark definitions and complete market/FX
  observation content in addition to row counts.
- Focused regression suites: PASS — 25 tests across provider, refresh policy, PostgreSQL refresh,
  and backup/restore coverage.
- Fresh full gates: `npm test` PASS — 54 files passed, 1 skipped; 209 tests passed, 11 skipped.
  `npm run lint`, `npm run typecheck`, `npm run build`, and `git diff --check` also passed; the
  three previously recorded Next navigation warnings remain unchanged.

### 2026-08-27 — Production hydration diagnosis

- The first production image and benchmark migration deployed successfully; container health and
  the network smoke passed, and exactly 11 benchmark definitions were restored.
- The authenticated portfolio read exposed a provider-boundary defect: Yahoo labels `TRY=X` daily
  bars in `Europe/London`, so a 26 August bar can carry a `25 August 23:00Z` timestamp. UTC date
  slicing rejected the complete FX response as outside the requested range.
- Added a regression using the observed timestamp and mapped FX rows with Yahoo's declared
  `exchangeTimezoneName`. The test failed before the fix and passed afterward.
- Fresh gates after the fix: `npm test` PASS — 54 files passed, 1 skipped; 210 tests passed,
  11 skipped. `npm run lint`, `npm run typecheck`, and `npm run build` also passed with only the
  three already recorded Next navigation warnings.

### 2026-08-27 — Production acceptance

- Deployed commit `cfda38ef19ba7cf0d5109892e45ce1c6acdda4b4`; the application and PostgreSQL
  containers were healthy, and the network smoke again proved private application access,
  loopback-only PostgreSQL on `127.0.0.1:55437`, and refused non-loopback DB access.
- Authenticated portfolio and timeseries reads returned 200. Retained coverage included both open
  holdings, all 11 ordered pure-adjusted-close benchmarks, and the historical USD/TRY series
  through the valuation window. Exact holdings and financial values remain in secured local
  evidence; tracked history retains only the redacted pass statement.
- Repeated same-day portfolio and timeseries bodies were byte-equivalent by SHA-256; observation
  counts and maximum fetch times did not advance. Lifetime and year-to-date net dividends matched
  the secured preflight evidence; exact financial values are intentionally omitted here.
- Post-hydration backup `portfolio-20260827T130817Z.dump` succeeded. Restore into the isolated
  `portfolio_restore_20260827_130817` database returned `RESTORE_STATUS=VERIFIED`, including full
  benchmark/market/FX content digests; the temporary database was then dropped.
- Headless Chromium acceptance at 1440×900 and 390×844 found no generic loading error, displayed
  the Total Dividends KPI, rendered 11 pure benchmark rows, produced no failed API responses, and
  had no horizontal page overflow. Evidence images are retained in the ignored local
  `.artifacts/production-acceptance` directory.
