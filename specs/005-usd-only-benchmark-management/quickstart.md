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
$env:PORTFOLIO_BASE_URL = "https://portfolio.barisariburnu.com.tr"
$env:PORTFOLIO_USERNAME = "<from secret store>"
$env:PORTFOLIO_PASSWORD = "<from secret store>"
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

## 12. Production Evidence — 2026-08-28

Production acceptance passed against reviewed runtime commit
`dde346b32662229c339a68083ae53b74afcdaa34`. The saved server checkout remained dirty only in its
legacy SQLite file and was not reset, cleaned, or overwritten; the image was built from a separate
clean detached source at the reviewed commit.

- Rollback pair timestamp: `20260828T104623Z`.
- Prior image / protected tag:
  `sha256:929b657bf9f931f17fb967af8dffcbecc113a7a8488cd1e74620790b83df2afe` /
  `portfolio-benchmark-dashboard-app:rollback-20260828T104623Z`.
- Fresh dump: `portfolio-20260828T104623Z.dump`, mode `0600`, with an adjacent checksum file.
  SHA-256: `3881a7cf6eec49c2db53df84cfd4b66f75539e327c72a5d87af297036fd73d9e`.
- Restore smoke: `RESTORE_STATUS=VERIFIED`; restore-log SHA-256
  `946c9b3910d91ba3e96aa89940edbf619efa3ac1daf6994b240f94aaa95ef33c`.
  The allowlisted temporary database was dropped only after verification.
- Retained fingerprint before and after:
  `6d209daa9fe36c0f8600f8fae23fbf9c8da4dd7fc65cfabce8cadb387e3f7c90`.
  The intentional pre-drop FX count was 290 rows.
- Migration `20260827190000_drop_fx_observation` finished at
  `2026-08-28T10:54:35.892520Z`.
- Healthy application image:
  `sha256:81364128b999f12cd7291fc8073d79af6608d08b8709455be53c0ffb503ae941`;
  PostgreSQL container, volume, networks, and `127.0.0.1:55437` mapping were unchanged.
- Authenticated login and both repeated portfolio/timeseries reads returned HTTP 200.
  Repeated bodies were byte-identical: portfolio SHA-256
  `71f26325b511ae931453bdc02258ff1c1051884776e84ba3f425ad630bb9af50`;
  timeseries SHA-256
  `41a4e978855519c845ac7873265d68e5890f75ff59238092d71753567aba39af`.
- API structures were USD-only. Holdings and lifetime/YTD dividend values were verified locally
  without recording their values; redacted hashes are
  `e6d034d3fe343b9c3d1033ffd559d11d4388e96120d736a7d0c1327540f39292` and
  `21b71adb4d619499752a3689281c6de2ef3564ecd584e1e86b855ceda3459594`.
  API and database benchmark-order hashes matched at
  `8b29f7ba5d805823e2090546b4768eb6cd06169f6bb0853560f43e180363ecb2`.
- Authenticated `/api/exchange-rate` returned 404, API structures contained no TRY/FX fields,
  and the browser run observed no exchange-rate request.
- PostgreSQL accepted the server loopback probe, refused the non-loopback probe, and accepted the
  equivalent unique-local-port SSH forward used by DBeaver. No public database exposure was added.
- The final Playwright run passed both projects and created exactly six files under the ignored
  `.artifacts/production-acceptance/screenshots/` directory. All six were visually inspected and
  approved with loaded content, no spinner/skeleton/error, and no horizontal overflow:
  - `overview-desktop.png`: `1c0447c6351c94370351e6c573e8fea313b5deabbcb66695e44c547d070732fa`
  - `overview-mobile.png`: `618fb7a9cfb7ef23f5d164941f0fd4f38a2aeb90f1ba5bd9bc1a2677214e1cb2`
  - `holdings-desktop.png`: `d3fb6e8403596b1afa9eeb927d45fc36bbfe088a8e1a89ef378da602a22fe67d`
  - `holdings-mobile.png`: `885e7de3e486a5112b16e5815ddb02b110f867ccc35264bcdcab289fe669949f`
  - `benchmark-manager-desktop.png`:
    `bf1e0b00de6f559c8a82c6a53289fb40e9a6be79e400acfc02d2f4e32f7fd1d8`
  - `benchmark-manager-mobile.png`:
    `d4529138dbedf9da03af1af637067b7be3b327bd4590b44fed74eb48644a221f`

Raw authenticated bodies, screenshots, holdings, exact financial totals, and transient cookies
remain untracked. The cookie artifact was removed after acceptance. No benchmark definition or
transaction command was issued during production acceptance.

## 13. Final Remediation Evidence - 2026-08-28

The application-only recovery changes passed final review at
`31f86af1462f8572ec5a487106c00cefe877ac4d` with no Critical or Important findings. The reviewed
range from `dde346b32662229c339a68083ae53b74afcdaa34` contained no Prisma schema, migration,
database DDL, or persistent database mutation, so no database backup, restore, or explicit
migration was performed for this release.

- Exact healthy image:
  `sha256:1a970e24fde668f8318b04b1d2318d69ec52c2af666a9e4b2c83316222d429f4`.
- Healthy application container:
  `a67e9215aaaf34345c57273bb2800e5834f7d25fea85936d63bea3883598a483`.
- Protected prior image:
  `sha256:81364128b999f12cd7291fc8073d79af6608d08b8709455be53c0ffb503ae941`,
  tagged `portfolio-benchmark-dashboard-app:rollback-remediation-retry-20260828T145731Z`.
- PostgreSQL container remained
  `a48a928f44d7e53d31a03889e8ce4c8b150591567bb4cb92294ad7900b719e93`; canonical port,
  mount, volume, network, and loopback checks passed without database commands.
- Build, compose, and named-check log hashes are
  `795a9ee1471de78c31c37eb142260c4c62974fe1fbb4bcba73847bcb49c32be2`,
  `ecdd9e3e79536f3e0cc3a5b817d628ad821e6b8dc8ad9cebce337d77babb74bc`, and
  `51fe831177024b50f3c736bd997dd82ee6e7ae1fa1783f7c572d2845f1241022`.
- Fresh credentialed repeated bodies were byte-identical and contained zero TRY tokens:
  portfolio `01aff98836deda3b8e928535b4b28582ff9a392c0d224347459233b91d1801a2`;
  timeseries `41a4e978855519c845ac7873265d68e5890f75ff59238092d71753567aba39af`.
  Authenticated `/api/exchange-rate` returned 404.
- Desktop/mobile Playwright passed 2/2. The refreshed six-image set passed visual QA with loaded
  desktop and responsive mobile content, no spinner/error/TRY leak, and no horizontal overflow.

Bodies, holdings, exact financial values, screenshots, credentials, and cookies remain ignored.
No benchmark definition or transaction mutation was performed, and no merge occurred.
