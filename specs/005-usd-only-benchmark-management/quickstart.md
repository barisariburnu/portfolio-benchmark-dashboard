# Quickstart: Validate USD-Only Benchmark Management

**Feature**: [spec.md](spec.md)  
**Data model**: [data-model.md](data-model.md)  
**Benchmark contract**: [contracts/benchmarks.openapi.yaml](contracts/benchmarks.openapi.yaml)

## 1. Prerequisites

- Node.js 22 and project dependencies installed.
- Docker available for the isolated PostgreSQL integration database.
- Production credentials supplied only through process environment variables when running the
  production acceptance suite.
- No real portfolio data or credentials written to logs, screenshots, source files, or test
  fixtures.
- Existing unrelated working-tree changes preserved.

Before implementation, confirm the checked-in Next.js 16 guidance has been read:

```powershell
Get-Content -Raw node_modules/next/dist/docs/01-app/01-getting-started/15-route-handlers.md
Get-Content -Raw node_modules/next/dist/docs/01-app/01-getting-started/07-mutating-data.md
Get-Content -Raw node_modules/next/dist/docs/01-app/01-getting-started/10-error-handling.md
Get-Content -Raw node_modules/next/dist/docs/02-guides/client-side-data-fetching/tanstack-query.md
```

Expected: route handlers remain request boundaries, authenticated responses are uncached, and
client mutations explicitly coordinate affected query caches.

## 2. Deterministic Local Gates

Run from the repository root:

```powershell
npm.cmd test
npm.cmd run lint
npm.cmd run typecheck
npm.cmd run build
npm.cmd run test:e2e
git diff --check
```

Expected:

- All applicable tests and build pass.
- USD portfolio and dividend fixtures do not depend on a live market or FX provider.
- No operational TRY/FX property, route request, control, value, or quality-note section appears.
- Cancellation product copy is clear while internal immutable mechanics remain intact.

Run the focused benchmark and persistence suites:

```powershell
npm.cmd test -- tests/unit/services/benchmark-market-validation.test.ts
npm.cmd test -- tests/contract/benchmark-routes.test.ts
npm.cmd test -- tests/integration/postgres/benchmark-definition-commands.test.ts
npm.cmd test -- tests/integration/postgres/backup.test.ts
```

Expected:

- Create normalizes and validates a symbol before persisting it.
- Concurrent duplicate creates store exactly one definition.
- Delete affects only an owned definition and retains matching market observations.
- Reorder writes a dense complete order or writes nothing.
- Empty lists remain empty after repeated reads.
- A same-count retained-row mutation fails the fingerprint comparison.

## 3. Financial Golden Scenarios

Verify the deterministic fixture covers:

1. USD deposit plus linked BUY commission.
2. Cash dividend and DRIP in the real portfolio.
3. Sale and withdrawal.
4. A contribution on a non-trading day.
5. A benchmark's own distribution represented by adjusted close.

Expected:

- Real portfolio holdings and net dividend metrics remain unchanged from the pre-feature USD
  fixture.
- No real cash dividend or DRIP becomes a benchmark cash flow.
- The benchmark receives the same external capital timing and earns its own total return exactly
  once.
- No synthetic DRIP commission exists.

## 4. Benchmark Manager Journeys

Exercise desktop, mobile, keyboard, and pointer projects:

1. Open `Benchmarklari Yonet`.
2. Add a valid symbol with surrounding whitespace and lowercase input.
3. Attempt an invalid symbol, a duplicate, and a simulated temporary provider failure.
4. Reorder by drag, then reorder by named move controls.
5. Remove one definition and confirm comparison regions converge.
6. Remove all definitions, reload twice, and confirm no default is recreated.
7. Re-add a removed symbol and confirm shared observations were retained/reused.
8. Force a stale reorder and confirm the authoritative list reloads.

Expected:

- Only the affected action is disabled while pending.
- Error messages distinguish validation, duplicate, unsupported data, provider failure, and stale
  order.
- Failed operations preserve or restore the last confirmed list.
- Empty table/chart regions explain that comparisons are optional.
- No primary benchmark is selected when the list is empty.

## 5. Migration Rehearsal

Use an isolated PostgreSQL database, never production, for the first migration rehearsal.

1. Start the test database and apply all existing migrations.
2. Seed representative retained rows and at least one FX observation.
3. Record row counts, full ordered fingerprints, USD totals, dividend totals, and benchmark order.
4. Create a custom-format dump and checksum.
5. Restore into a new empty database and compare fingerprints.
6. Apply the FX-drop migration.
7. Compare all retained fingerprints and functional totals again.
8. Confirm the FX table alone is absent.
9. Run the negative test that changes one retained field without changing row count.

Expected:

- Restore and post-migration retained evidence match exactly.
- The negative mutation is detected.
- The intentionally removed FX row count is recorded separately.
- No USD source-event value is transformed or deleted.

## 6. Production Preflight and Rollback Assets

From the production checkout:

1. Record current Git commit and application image digest.
2. Tag the current application image with a timestamped rollback tag.
3. Create a fresh PostgreSQL custom-format dump and adjacent SHA-256 checksum.
4. Restore the dump into a uniquely named temporary database.
5. Run the shared fingerprint script and compare it with the source database.
6. Record the expected FX row count that will be removed.
7. Verify all retained source financial fields are USD-only.
8. Drop only the verified temporary database after evidence is recorded.

Abort before deployment if the dump cannot be restored, fingerprints differ, an unexpected
currency dependency exists, or the rollback image cannot be resolved.

## 7. Deploy and Reconcile

Deploy only the exact reviewed commit:

1. Build and identify the new image digest.
2. Apply versioned migrations.
3. Replace only the portfolio application container.
4. Keep the PostgreSQL mapping at `127.0.0.1:55437`.
5. Check health and authenticated dashboard access.
6. Compare retained fingerprints, USD totals, benchmark order, and lifetime/YTD dividends with
   preflight evidence.

If migration, health, authentication, or reconciliation fails, restore the paired pre-change dump
and rollback image. Do not mix a database dump with an unrelated application image.

## 8. Authenticated API Evidence

Authenticate without printing the session cookie. Request the same as-of date twice from:

- `/api/portfolio`
- `/api/portfolio/timeseries`
- `/api/dividends`
- `/api/benchmarks`

Record redacted status codes and SHA-256 response hashes.

Expected:

- All return successful strict USD-only bodies.
- Repeated same-date portfolio and performance bodies are byte-equivalent.
- Benchmark order matches the database.
- Lifetime/YTD net dividends match preflight evidence.
- No TRY/FX field exists and product traffic does not request `/api/exchange-rate`.

## 9. Database Exposure and DBeaver

On the server, confirm PostgreSQL accepts loopback `127.0.0.1:55437` and does not accept the
server's non-loopback address. For DBeaver, use an SSH tunnel that maps a unique local port to the
server loopback endpoint:

```text
local unique port -> SSH host -> 127.0.0.1:55437
```

Record redacted reachability outcomes. Do not publish the database port or store tunnel passwords
in project files.

## 10. Loaded Production Acceptance

Supply values through environment variables:

```powershell
$env:PRODUCTION_BASE_URL = "https://portfolio.barisariburnu.com.tr"
$env:PRODUCTION_USERNAME = "<from secret store>"
$env:PRODUCTION_PASSWORD = "<from secret store>"
npx.cmd playwright test tests/e2e/production-acceptance.spec.ts --config=playwright.production.config.ts
```

The suite must wait for content, not only navigation. Capture exactly:

- `overview-desktop.png`
- `holdings-desktop.png`
- `benchmark-manager-desktop.png`
- `overview-mobile.png`
- `holdings-mobile.png`
- `benchmark-manager-mobile.png`

Before each capture, assert its own loaded region, absence of skeletons, absence of generic load
failure, absence of TRY/quality-note copy, and no horizontal overflow.

Expected:

- Overview shows loaded KPI, lifetime/YTD total dividends, and performance chart.
- Holdings shows the loaded open-assets table.
- Benchmark captures show the open manager and confirmed ordered list or purposeful empty state.
- A skeleton or content from a different tab does not count as evidence.

## 11. Evidence Record

Append to this guide and the production runbook only after proof:

- reviewed commit and application image digests;
- dump path identifier and checksum;
- migration identifier and timestamp;
- retained-table fingerprints and financial totals;
- authenticated response hashes;
- database exposure results;
- six screenshot paths and hashes.

Keep `specs/004-market-data-hydration/tasks.md` T043/T044 unchecked until the strengthened restore
and loaded visual evidence pass. Do not merge until final review reports ready and the owner asks
to merge.
