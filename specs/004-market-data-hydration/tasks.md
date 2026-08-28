# Tasks: Auditable Market Data Hydration

**Input**: Design documents from `/specs/004-market-data-hydration/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md),
[data-model.md](data-model.md), [contracts/](contracts/), [quickstart.md](quickstart.md)

**Tests**: Test-first development is mandatory. Every test task must be run and observed failing
for the intended missing behavior before its paired implementation task begins.

**Organization**: Tasks are grouped by user story so each increment remains independently
testable. Production deployment follows all three stories because it includes a data migration.

## Phase 1: Setup (Shared Test Infrastructure)

**Purpose**: Provide deterministic provider inputs and reusable refresh test doubles without
introducing production behavior.

- [x] T001 [P] Add representative BALI, SPYI, benchmark, and `TRY=X` daily chart fixture builders in `tests/fixtures/yahoo-chart.ts`
- [x] T002 [P] Add an in-memory refresh-state/store test double with write-call recording in `tests/helpers/observation-refresh-store.ts`
- [x] T003 [P] Extend the legacy SQLite fixture generator with ordered, duplicate, mixed-case, named, and single-fallback benchmark settings in `tests/fixtures/create-legacy-portfolio-fixture.mjs`

---

## Phase 2: Foundational (Blocking Contracts)

**Purpose**: Lock down server-only provider and storage boundaries shared by every story.

**⚠️ CRITICAL**: No user-story implementation starts until these contracts compile against test
doubles without importing Next.js or a live provider.

- [x] T004 Define `MarketHistoryProvider`, `ObservationRefreshStore`, refresh-state, result, and sanitized failure interfaces in `src/services/market-data/observation-refresh-store.ts` and `src/lib/market-data/types.ts`
- [x] T005 Add compile-time provider/store contract assertions without runtime behavior in `tests/unit/services/market-data/observation-refresh-contracts.test.ts`
- [x] T006 Run `npm run typecheck` and update `tests/helpers/observation-refresh-store.ts` until the foundational interfaces compile without network access

**Checkpoint**: Provider, persistence, and refresh-policy units can now be developed independently.

---

## Phase 3: User Story 1 - Open an Accurate Portfolio Dashboard (Priority: P1) 🎯 MVP

**Goal**: Hydrate and retain raw close, adjusted close, and USD/TRY daily observations before the
portfolio and performance calculations read them.

**Independent Test**: With source events and benchmark definitions present but observation tables
empty, one authenticated portfolio read populates dated observations and returns a calculated real
portfolio; a second same-day read performs no provider retrieval.

### Tests for User Story 1

- [x] T007 [P] [US1] Write failing server-only bounded-queue client plus raw/adjusted close, FX, invalid currency/date/value, duplicate-day, and exclusive-end-date adapter tests in `tests/unit/lib/market-data/yahoo-client.test.ts` and `tests/unit/lib/market-data/yahoo-provider.test.ts`
- [x] T008 [P] [US1] Write failing empty-coverage, current-day refresh, historical reuse, symbol normalization, provider failure, and in-flight deduplication tests in `tests/unit/services/market-data/ensure-observations.test.ts`
- [x] T009 [P] [US1] Write failing batch insert, conflict update, adjusted-history replacement, and concurrent uniqueness tests in `tests/integration/postgres/observation-refresh-store.test.ts`
- [x] T010 [P] [US1] Write a failing authenticated route contract test proving refresh runs before analysis, same-day retained coverage skips refresh, and every used observation exposes source/date/fetch/freshness metadata in `tests/contract/portfolio-route.test.ts`
- [x] T011 [P] [US1] Write a failing timeseries route contract test proving the requested event range is hydrated before series construction in `tests/contract/portfolio-timeseries-route.test.ts`

### Implementation for User Story 1

- [x] T012 [US1] Implement the server-only bounded-queue client plus validated daily market and USD/TRY `chart` adapters in `src/lib/market-data/yahoo-client.ts` and `src/lib/market-data/yahoo-provider.ts` until T005 and T007 pass
- [x] T013 [US1] Implement once-per-day refresh decisions, full-range current refresh, all-settled failure isolation, and in-process request deduplication in `src/services/market-data/ensure-observations.ts` until T008 passes
- [x] T014 [US1] Implement bounded PostgreSQL market/FX conflict-upsert batches and refresh-state queries in `src/services/market-data/prisma-observation-refresh-store.ts` until T009 passes
- [x] T015 [US1] Invoke observation hydration after authenticated source/benchmark discovery and before `buildPortfolioAnalysis` reads observations in `src/app/api/portfolio/route.ts` and `src/services/portfolio/build-portfolio-analysis.ts` until T010 passes
- [x] T016 [US1] Invoke the same hydration service before observation reads in `src/app/api/portfolio/timeseries/route.ts` until T011 passes
- [x] T017 [US1] Write failing authenticated price and exchange-rate route tests proving provider failure returns no hard-coded or invented numeric fallback in `tests/contract/price-fx-routes.test.ts`
- [x] T018 [US1] Replace legacy lookup fallbacks with the validated provider/retained-observation path in `src/app/api/prices/route.ts`, `src/app/api/exchange-rate/route.ts`, and `src/lib/yahoo-finance.ts`, then run the focused US1 suites and same-day performance scenario from `specs/004-market-data-hydration/quickstart.md`

**Checkpoint**: The real portfolio and performance series calculate from retained observations
without any benchmark restoration dependency.

---

## Phase 4: User Story 2 - Compare the Restored Alternatives (Priority: P2)

**Goal**: Restore the 11 saved production benchmarks in order and make future SQLite imports and
reconciliation preserve the same first-class definitions.

**Independent Test**: Import the legacy fixture twice and verify exact benchmark identities,
ownership, normalized symbols, order, names, methodology, count, and zero duplicates; apply the
backfill to already-imported settings and obtain the same result.

### Tests for User Story 2

- [x] T019 [P] [US2] Write failing ordered-list, blank, duplicate, casing, saved-name, generic-name, and single-symbol fallback normalization tests in `tests/unit/services/migration/legacy-benchmarks.test.ts`
- [x] T020 [P] [US2] Extend the failing SQLite import integration assertions to require benchmark definitions, exact rerun reconciliation, and no cross-user ownership leakage in `tests/integration/postgres/sqlite-import.test.ts`
- [x] T021 [P] [US2] Write a failing multi-user migration scenario that seeds owned legacy settings before the new backfill and expects idempotent owner-scoped definitions afterward in `tests/integration/postgres/benchmark-backfill.test.ts`

### Implementation for User Story 2

- [x] T022 [US2] Implement pure legacy-setting projection into normalized benchmark definitions in `src/services/migration/legacy-benchmarks.ts` until T019 passes
- [x] T023 [US2] Add benchmark definitions to source/target snapshots, ownership checks, fingerprints, and verified reconciliation in `scripts/reconcile-migration.ts` and `src/services/migration/reconciliation-report.ts`
- [x] T024 [US2] Insert normalized benchmark definitions transactionally and idempotently in `scripts/migrate-sqlite-to-postgres.ts` until T020 passes
- [x] T025 [US2] Add an idempotent versioned production backfill in `prisma/migrations/20260827090000_restore_legacy_benchmarks/migration.sql` until T021 passes
- [x] T026 [US2] Extend reconciliation JSON validation and fixture expectations for benchmark identities/order/methodology in `specs/002-postgres-security-migration/contracts/reconciliation-report.schema.json` and `tests/integration/postgres/sqlite-import.test.ts`
- [x] T027 [US2] Include observation and benchmark counts in restore fingerprints and smoke assertions in `scripts/db-restore-smoke.sh`
- [x] T028 [US2] Run migration deploy, importer dry-run/apply/rerun, and restore-smoke validation against the disposable PostgreSQL service using `specs/004-market-data-hydration/quickstart.md`

**Checkpoint**: All saved pure alternatives are first-class, hydrated, and independently
reconcilable; real DRIP and cash dividends remain excluded from them.

---

## Phase 5: User Story 3 - Understand Unavailable or Stale Results (Priority: P3)

**Goal**: Preserve usable retained data through provider failures and identify genuinely missing
observations in the API/UI instead of showing only a generic error.

**Independent Test**: With the provider disabled, permitted retained observations still calculate;
without a permitted observation, the response names the missing symbol/pair and date and contains
no substituted numeric value.

### Tests for User Story 3

- [x] T029 [P] [US3] Write failing typed missing-price and missing-FX propagation tests, including `pair: USDTRY`, in `tests/unit/domain/portfolio/observation-error.test.ts`, `tests/unit/domain/portfolio/portfolio.test.ts`, and `tests/unit/domain/portfolio/benchmark.test.ts`
- [x] T030 [P] [US3] Write failing retained-data continuity, structured observation 422 `qualityIssues`, and distinct date-validation 422 contract tests in `tests/contract/portfolio-route.test.ts` and `tests/contract/portfolio-timeseries-route.test.ts`
- [x] T031 [P] [US3] Write a failing dashboard error-state component test for the localized missing instrument/date message in `tests/components/dashboard/dashboard-shell.test.tsx`

### Implementation for User Story 3

- [x] T032 [US3] Implement `UnavailableObservationError`, add FX-pair context to `QualityIssue`, and replace missing-observation `TypeError` paths without changing the ten-day selection rule in `src/domain/portfolio/observation-error.ts`, `src/domain/portfolio/quality.ts`, `src/domain/portfolio/portfolio.ts`, and `src/domain/portfolio/benchmark.ts` until T029 passes
- [x] T033 [US3] Return sanitized structured quality issues for typed observation failures while retaining generic handling for unexpected faults in `src/app/api/portfolio/route.ts` and `src/app/api/portfolio/timeseries/route.ts` until T030 passes
- [x] T034 [US3] Preserve the API's localized error through `ApiError` and render the specific message with retry guidance in `src/lib/api/client.ts`, `src/components/dashboard/dashboard-shell.tsx`, and `src/components/dashboard/data-region-state.tsx` until T031 passes
- [x] T035 [US3] Run provider-disabled retained/missing scenarios and desktop/mobile error-state acceptance checks from `specs/004-market-data-hydration/quickstart.md`

**Checkpoint**: All three user stories are functional; unavailable data is explicit and no fallback
financial value is invented.

---

## Phase 6: Polish, Verification, and Production Cutover

**Purpose**: Complete documentation, full quality gates, reversible deployment, hydration, and
owner-visible acceptance.

- [x] T036 [P] Document refresh timing, observation inspection, provider failure diagnosis, and safe manual retry in `docs/runbooks/market-data-refresh.md`
- [x] T037 [P] Update production cutover and rollback steps for benchmark backfill and observation hydration in `docs/runbooks/production-cutover.md`
- [x] T038 Run `speckit-analyze` and resolve all critical cross-artifact inconsistencies in `specs/004-market-data-hydration/spec.md`, `plan.md`, and `tasks.md`
- [x] T039 Run fresh `npm test`, `npm run lint`, `npm run typecheck`, and `npm run build`, recording exact commands and outcomes in `specs/004-market-data-hydration/quickstart.md`
- [x] T040 Create and checksum a new pre-change PostgreSQL dump, preserve current image/commit/SQLite evidence, and record rollback inputs in `docs/runbooks/production-cutover.md`
- [x] T041 Deploy the versioned migration and application image, then verify container health, private app binding, loopback-only `127.0.0.1:55437`, and refused non-loopback DB access with `scripts/network-smoke.sh`
- [x] T042 Perform authenticated production hydration and verify 200 responses, BALI/SPYI plus 11 benchmark coverage, USD/TRY coverage, benchmark order, dividends, and byte-equivalent same-day repeat output against `specs/004-market-data-hydration/quickstart.md`
- [x] T043 Run production backup/restore smoke after intentional FX removal and compare full retained owner, source-event, benchmark, market-observation, and dividend fingerprints using `scripts/db-backup.sh` and `scripts/db-restore-smoke.sh`
- [x] T044 Complete loaded desktop and mobile visual acceptance for USD KPI, holdings, total dividends, benchmark management/empty state, performance chart, and localized errors, recording any finding in `specs/004-market-data-hydration/quickstart.md`
- [ ] T045 Request code review, resolve validated findings, and rerun affected tests before marking `specs/004-market-data-hydration/tasks.md` complete
- [ ] T046 Merge `codex/004-market-data-hydration` into `main` only after all checks pass, push the verified result, and retain every pre-change backup and prior image

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: Starts immediately.
- **Foundational (Phase 2)**: Depends on fixture/test-double setup and blocks user-story code.
- **User Story 1 (Phase 3)**: Depends on Phase 2; provides the refresh path used by later stories.
- **User Story 2 (Phase 4)**: Depends on Phase 2 and integrates with US1 for calculated alternatives;
  its normalization/import tests can be developed independently.
- **User Story 3 (Phase 5)**: Depends on US1 refresh outcomes and existing quality selection; it does
  not depend on benchmark restoration for missing real-portfolio observation cases.
- **Polish/Cutover (Phase 6)**: Depends on all selected user stories and every deterministic test.

### User Story Dependencies

- **US1 (P1)**: MVP after Foundation; no dependency on US2 or US3.
- **US2 (P2)**: Benchmark migration is independently testable after Foundation; production
  benchmark valuation additionally consumes US1 observations.
- **US3 (P3)**: Typed missing-data responses consume US1's refresh result but preserve the existing
  calculation methodology.

### Within Each User Story

- Write and run focused tests first; confirm the expected behavior failure.
- Implement mapper before refresh policy, refresh policy before persistence integration, and
  persistence before route integration.
- For migration, normalize before importing, import before reconciling, and test the backfill on an
  already-populated state.
- Run the story checkpoint suite before starting the next story.

### Parallel Opportunities

- T001, T002, and T003 touch independent test infrastructure.
- T007-T011 are independent failing-test surfaces and can be authored before implementation.
- T019-T021 cover independent unit/import/backfill behavior.
- T029-T031 cover independent domain, contract, and component behavior.
- T036 and T037 are independent documentation changes after behavior stabilizes.

## Parallel Example: User Story 1

```text
Task T007: Provider mapping tests in tests/unit/lib/market-data/yahoo-provider.test.ts
Task T008: Refresh-policy tests in tests/unit/services/market-data/ensure-observations.test.ts
Task T009: PostgreSQL upsert tests in tests/integration/postgres/observation-refresh-store.test.ts
Task T010: Portfolio route refresh contract in tests/contract/portfolio-route.test.ts
Task T011: Timeseries route refresh contract in tests/contract/portfolio-timeseries-route.test.ts
```

## Parallel Example: User Story 2

```text
Task T019: Legacy setting normalization unit tests
Task T020: SQLite importer/reconciliation integration assertions
Task T021: Already-imported production backfill integration scenario
```

## Implementation Strategy

### MVP First

1. Complete setup and foundational contracts.
2. Complete US1 through T018.
3. Verify the real portfolio can hydrate and calculate independently.
4. Continue to US2 before production deployment because production requires restored benchmarks.

### Incremental Delivery

1. US1 repairs real portfolio and timeseries availability.
2. US2 restores pure alternatives and completes migration/reconciliation correctness.
3. US3 makes upstream failure states specific and trustworthy.
4. Phase 6 performs one reversible production deployment and acceptance pass.

## Notes

- `[P]` means different files or isolated failing tests can be prepared concurrently; actual
  implementation remains dependency ordered.
- Live provider calls are forbidden in automated tests.
- Do not loosen observation-selection distance or copy real dividends into benchmarks.
- Do not remove the SQLite freeze, PostgreSQL backups, old image, or prior migration evidence.
- Every completed task must change from `[ ]` to `[x]` only after its stated validation passes.
