# Production PostgreSQL Cutover and Rollback

This runbook is a release gate. Do not run the cutover merely because staging passed. Record every
check with timestamps and secret-free output, obtain owner approval immediately before the live
freeze, and retain the prior release until acceptance.

## 1. Preflight

- Record the current Git commit, previous image tag, Compose file checksum, running container/image
  IDs, public application origin, and UTC start time.
- Confirm ports `127.0.0.1:7505` and `127.0.0.1:55437` are reserved for this stack and the public
  database port is refused using `scripts/network-smoke.sh`.
- Confirm `APP_PUBLIC_ORIGIN` is the exact public HTTPS origin, registration is disabled, and JWT,
  admin DB, and app DB secrets are present only in the protected environment.
- Run typecheck, lint, unit, PostgreSQL integration, authentication e2e, production build, network,
  and restore suites from the feature quickstart. Any unexplained failure blocks cutover.
- Confirm free disk space is sufficient for the frozen SQLite copy, PostgreSQL import, two dumps,
  and temporary restore database.
- Record retained-table counts, ordered benchmark ownership, the exact pre-migration
  `FxObservation` count that the USD-only migration will intentionally remove, and the full
  `scripts/db-fingerprint.sql` row before any migration. A zero market-observation count is
  expected only before the first hydration and must not be treated as successful post-cutover
  evidence.

## 2. Freeze and protect the source

1. Announce the write freeze and stop the old application without deleting its container, image, or
   SQLite volume/file.
2. Resolve the exact SQLite source path. Copy it to the protected external backup directory; never
   operate on a guessed path or a writable live file.
3. Record SHA-256, byte size, owner/mode, and UTC timestamp for the frozen copy. Verify the checksum
   after the copy.

## 3. Import and reconcile

1. Start the dedicated PostgreSQL 17 service on loopback and confirm it is healthy.
2. Apply committed Prisma migrations with `prisma migrate deploy`; never use `db push` or a data-loss
   flag.
3. Run the SQLite importer in dry-run mode against the frozen copy. Require a schema-valid report
   whose status is `VERIFIED`.
4. Run the importer once with `--apply` into the empty production target. Save the secret-free JSON
   report and require every ownership, count, monetary, dividend, commission, and quantity check to
   pass. Rerun detection must report the already-completed import rather than duplicating rows.
5. Run `/app/scripts/db-backup.sh` immediately and verify the dump checksum.
6. Restore that dump into a separately named empty database using the restore runbook. Require
   `RESTORE_STATUS=VERIFIED`, then remove only that temporary database.

## 3a. Benchmark backfill and first hydration

1. Apply the committed benchmark-backfill migration once. Verify exactly 11 distinct definitions
   for the owner, their saved order and names, and the `pure-adjusted-close` methodology. Apply the
   migration a second time and require zero additional rows.
2. Start the new application image, authenticate through the public HTTPS origin, then read
   `/api/portfolio` and `/api/portfolio/timeseries` once. Allow up to 15 seconds for first hydration.
3. Require HTTP 200 and retained coverage for BALI, SPYI, and all 11 benchmark symbols.
   Inspect source, market date, freshness, and fetch time using the market refresh runbook.
4. Capture response bodies and observation counts/max fetch times without cookies. Repeat both
   reads on the same UTC day. Require byte-equivalent bodies and unchanged counts/fetch times.
5. Reconcile lifetime and year-to-date dividends before and after hydration. Benchmark hydration
   must not transfer real-portfolio cash or DRIP dividends into the pure alternatives.
6. Any missing benchmark, changed order, invented zero/fallback value, duplicate row, or owner
   mismatch blocks acceptance and triggers rollback.

## 4. Application smoke and owner acceptance

- Start the new image behind the existing HTTPS proxy. Confirm container health within 60 seconds.
- Verify public-origin login, Secure/HttpOnly/SameSite cookie attributes, logout, legacy-password
  Argon2id upgrade, disabled registration, rate limiting, and copied-session revocation.
- On desktop and mobile widths, verify USD dashboard totals, positions, transactions,
  lifetime/YTD dividends, benchmark methodology disclosure, chart gaps/freshness, and add/edit flows.
- Confirm DBeaver works only through the SSH tunnel to `127.0.0.1:55437`.
- Run `scripts/network-smoke.sh` with the host's non-loopback address and require both the private
  application bind and loopback PostgreSQL checks to pass while the non-loopback DB probe is
  refused.
- Present the reconciliation evidence and representative pre/post monetary values to the owner.
  Keep the write freeze until explicit acceptance.

## 5. Secret rotation and release

After owner acceptance, rotate the shared login password, JWT signing secret, PostgreSQL admin
password, and application-role password using an out-of-band password manager. Restart with the new
values and verify login again. JWT rotation intentionally invalidates every prior session.

Do not delete the SQLite source yet. Retain its protected checksum copy and the exact
pre-migration PostgreSQL dump plus prior-image pair for the agreed acceptance window.

## 6. Rollback trigger and procedure

Rollback immediately on failed reconciliation, missing/changed financial data, broken authentication,
unhealthy startup, or an owner rejection. Target elapsed time is under 15 minutes.

1. Re-enable the write freeze and record the failure and UTC rollback start.
2. Stop the new application container; do not delete its PostgreSQL volume. Create and checksum a
   failure-state PostgreSQL dump when the database is healthy enough.
3. Restore the previous Compose/image references. If the prior release used PostgreSQL, restore the
   exact pre-change dump into the preserved target according to the database restore runbook. If it
   used SQLite, restore the exact frozen SQLite source path. Verify the selected checksum before
   starting the prior release.
4. Start the prior application behind the same proxy and smoke login, portfolio totals, transactions,
   dividends, and one representative benchmark without accepting writes first.
5. When the owner confirms the prior state, reopen writes. Record the rollback finish time and prove
   it met the 15-minute objective.
6. Preserve all failed-cutover evidence for diagnosis. Never retry production until the defect is
   fixed and the full staging rehearsal passes again.

## 7. Release evidence — 2026-08-27 market-data hydration

This section is historical pre-USD-only evidence; its FX counts and USD/TRY coverage do not
describe the current schema or current acceptance requirements.

Pre-change evidence captured at `2026-08-27T11:59:50Z` before the application image or database
was changed:

- Git commit: `cc9a1c4bb29ed903347a97c6f26892ca644fb8c6`
- Compose SHA-256: `d7c6d823f7df7b0e624b94eec5a0693de844e91e1201a02ad9307337570e0852`
- Application image: `sha256:d01878a794f842d8b7eb1c92fa9c17ccb30c0d5cf689167602e0c7caca94c706`
- Protected rollback tag: `portfolio-benchmark-dashboard-app:rollback-20260827T115950Z`
- Frozen SQLite SHA-256: `a0cc70bed1cff62a51e7d8508e54ff97654ecb1642a63a200d4b40ba2aabde78`
- Frozen SQLite directory: `/home/bariburnu/personal/portfolio-benchmark-backups/cutover-20260827T051447Z`
- Pre-change PostgreSQL dump:
  `/home/bariburnu/personal/portfolio-benchmark-backups/portfolio-20260827T120116Z.dump`
  with adjacent `.sha256`; `sha256sum -c` reported `OK`, size 34,792 bytes, mode `0600`.
- Pre-change counts: 1 owner, 0 benchmark definitions, 0 market observations, and 28 FX
  observations. These zero values document the production incident and are not acceptance values.
- Available disk before release: 135 GiB.

Image rollback inputs are the protected tag above and the recorded commit. If database rollback is
required, use the exact pre-change dump through the separately documented restore procedure; never
restore over the production database in place or remove the current volume first.

Acceptance completed at `2026-08-27T13:15:22Z` on commit
`cfda38ef19ba7cf0d5109892e45ce1c6acdda4b4`. The healthy application image is
`sha256:929b657bf9f931f17fb967af8dffcbecc113a7a8488cd1e74620790b83df2afe`.
The verified post-hydration backup is
`/home/bariburnu/personal/portfolio-benchmark-backups/portfolio-20260827T130817Z.dump`
with its adjacent checksum. All pre-change evidence and the rollback-tagged image remain retained.

## 8. USD-only migration gate

Task 5 validates this procedure only against disposable local PostgreSQL databases. Before the
production migration in Task 6:

1. Freeze writes, create a fresh custom-format dump plus adjacent checksum, and record the exact
   rollback image digest/tag. Keep the dump and image paired.
2. Capture the full retained-data fingerprint, USD totals, dividend totals, benchmark order, and
   the expected number of FX rows that the one-statement migration removes.
3. Restore the dump into a separately named empty database, deploy every committed migration, and
   require the post-migration source and restore fingerprints to match exactly.
4. Preserve the automated negative corruption evidence: changing a restored trade commission by
   `0.01` leaves the row count unchanged but changes `trade_digest`.
5. Verify DBeaver reaches PostgreSQL only through its SSH tunnel to `127.0.0.1:55437`, and prove
   the host's non-loopback database endpoint is refused.

Task 6 owns the fresh production dump, migration, restore output, loaded screenshots, and final
evidence identifiers. Do not mark the legacy T043/T044 evidence tasks complete before those checks.

## 9. Release evidence — 2026-08-28 USD-only migration

Task 6 passed on reviewed runtime commit
`dde346b32662229c339a68083ae53b74afcdaa34`. Deployment used an isolated clean detached source;
the dirty saved server checkout was preserved.

- Rollback pair `20260828T104623Z`: prior image
  `sha256:929b657bf9f931f17fb967af8dffcbecc113a7a8488cd1e74620790b83df2afe`,
  tag `portfolio-benchmark-dashboard-app:rollback-20260828T104623Z`, and fresh dump
  `portfolio-20260828T104623Z.dump`.
- Dump SHA-256:
  `3881a7cf6eec49c2db53df84cfd4b66f75539e327c72a5d87af297036fd73d9e`;
  dump and checksum modes were `0600`.
- Restore smoke returned `RESTORE_STATUS=VERIFIED`; retained fingerprints matched at
  `6d209daa9fe36c0f8600f8fae23fbf9c8da4dd7fc65cfabce8cadb387e3f7c90`.
  The verified temporary database was removed. The intentional migration input contained 290 FX
  rows.
- Migration `20260827190000_drop_fx_observation` completed at
  `2026-08-28T10:54:35.892520Z`. The healthy replacement image is
  `sha256:81364128b999f12cd7291fc8073d79af6608d08b8709455be53c0ffb503ae941`.
  Only the application container changed; PostgreSQL identity, volume, networks, and loopback
  `127.0.0.1:55437` mapping remained unchanged.
- Repeated authenticated portfolio and timeseries bodies were byte-identical with SHA-256 values
  `71f26325b511ae931453bdc02258ff1c1051884776e84ba3f425ad630bb9af50` and
  `41a4e978855519c845ac7873265d68e5890f75ff59238092d71753567aba39af`.
  API/database benchmark order matched; holdings and dividend reconciliation passed with exact
  values retained only in ignored local evidence.
- Authenticated `/api/exchange-rate` returned 404, USD-only structures contained no TRY/FX field,
  and browser traffic contained no exchange-rate request.
- Server loopback access passed, non-loopback database access was refused, and an equivalent
  unique-port SSH forward proved the documented DBeaver pattern.
- Exactly six final screenshots under
  `.artifacts/production-acceptance/screenshots/` were visually approved. Their SHA-256 values,
  in overview desktop/mobile, holdings desktop/mobile, and manager desktop/mobile order, are:
  `1c0447c6351c94370351e6c573e8fea313b5deabbcb66695e44c547d070732fa`,
  `618fb7a9cfb7ef23f5d164941f0fd4f38a2aeb90f1ba5bd9bc1a2677214e1cb2`,
  `d3fb6e8403596b1afa9eeb927d45fc36bbfe088a8e1a89ef378da602a22fe67d`,
  `885e7de3e486a5112b16e5815ddb02b110f867ccc35264bcdcab289fe669949f`,
  `bf1e0b00de6f559c8a82c6a53289fb40e9a6be79e400acfc02d2f4e32f7fd1d8`, and
  `d4529138dbedf9da03af1af637067b7be3b327bd4590b44fed74eb48644a221f`.

Sensitive bodies, screenshots, holdings, exact totals, and cookies were not tracked. Production
acceptance was read-only at the product layer; no benchmark or transaction mutation was performed.

## 10. Final application-only remediation - 2026-08-28

The final review reported READY with no Critical or Important findings at
`31f86af1462f8572ec5a487106c00cefe877ac4d`. The diff from the deployed USD-only base
`dde346b32662229c339a68083ae53b74afcdaa34` contained no Prisma schema, migration, database DDL,
or persistent database mutation. No database backup, restore, or explicit migration was required
for this application-only remediation.

- The branch was pushed normally without force or merge. Production build input was a clean
  isolated detached checkout of the exact reviewed commit; the dirty saved server checkout was
  not reset, cleaned, or used as build context.
- Prior healthy image
  `sha256:81364128b999f12cd7291fc8073d79af6608d08b8709455be53c0ffb503ae941`
  remains protected by
  `portfolio-benchmark-dashboard-app:rollback-remediation-retry-20260828T145731Z`.
- The replacement image is
  `sha256:1a970e24fde668f8318b04b1d2318d69ec52c2af666a9e4b2c83316222d429f4`;
  healthy application container ID:
  `a67e9215aaaf34345c57273bb2800e5834f7d25fea85936d63bea3883598a483`.
- Build-log SHA-256:
  `795a9ee1471de78c31c37eb142260c4c62974fe1fbb4bcba73847bcb49c32be2`.
  Final compose/check-log SHA-256 values:
  `ecdd9e3e79536f3e0cc3a5b817d628ad821e6b8dc8ad9cebce337d77babb74bc` and
  `51fe831177024b50f3c736bd997dd82ee6e7ae1fa1783f7c572d2845f1241022`.
- Only the application container was replaced. PostgreSQL container
  `a48a928f44d7e53d31a03889e8ce4c8b150591567bb4cb92294ad7900b719e93`, its mounts,
  volume, networks, and loopback `127.0.0.1:55437` mapping were unchanged.
- Docker health, the captured application bind login, and public login returned healthy/200.
  The unauthenticated removed API remained protected with 401. Credentialed acceptance returned
  404 for `/api/exchange-rate`.
- Repeated credentialed portfolio and timeseries reads returned 200, were byte-identical, and
  contained zero TRY tokens. SHA-256 values:
  `01aff98836deda3b8e928535b4b28582ff9a392c0d224347459233b91d1801a2` and
  `41a4e978855519c845ac7873265d68e5890f75ff59238092d71753567aba39af`.
- Desktop and mobile Playwright acceptance passed. Exactly six refreshed PNGs were visually
  approved with loaded responsive content, no loading/error state, no TRY leak, and no horizontal
  overflow. Raw bodies, screenshots, financial values, and credentials remain ignored.

Pre-success orchestration assertions caused automatic application-only rollbacks. Each rollback
restored the exact prior image to healthy state and preserved PostgreSQL identity. The final
instrumented deployment used canonical JSON topology comparisons and passed every named invariant.
