# Tasks: USD-Only Benchmark Management

**Input**: Design documents from `specs/005-usd-only-benchmark-management/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md

**Tests**: Required. The constitution mandates red-green-refactor for financial, persistence,
migration, and authentication behavior.

**Organization**: Tasks are grouped by independently testable user story. The SDD controller
executes the six implementation groups sequentially even where `[P]` identifies file-level
parallel opportunities.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Different files and no dependency on an incomplete task in the same phase
- **[Story]**: User story from spec.md
- Every task names exact paths

## Phase 1: Setup and Safety Baseline

**Purpose**: Preserve current work, establish deterministic evidence, and prevent accidental
scope loss.

- [x] T001 Record current branch, baseline commit, working-tree files, and passing test counts in .superpowers/sdd/2026-08-27-usd-only-benchmark-management/progress.md
- [x] T002 [P] Inventory operational TRY/FX, quality-note, and reversal-copy references with rg and record expected removals in specs/005-usd-only-benchmark-management/quickstart.md
- [x] T003 [P] Record only synthetic golden-fixture USD totals and baseline assertions in .superpowers/sdd/2026-08-27-usd-only-benchmark-management/progress.md; reserve real portfolio evidence for the git-ignored secured production evidence flow in T055

---

## Phase 2: Foundational Contracts

**Purpose**: Establish the shared USD-only and owner-scoped interfaces that every story consumes.

**CRITICAL**: No story implementation begins until focused tests describe these contracts.

- [x] T004 Add failing strict USD-only DTO and formatter tests in tests/unit/lib/api/portfolio-contract.test.ts and tests/unit/lib/format-financial.test.ts
- [x] T005 [P] Add failing USD-only repository and refresh-result type assertions in tests/unit/services/market-data/observation-refresh-contracts.test.ts and tests/helpers/observation-refresh-store.ts
- [x] T006 Add failing benchmark schema tests for normalized symbols, complete ordered IDs, and strict response shapes in tests/unit/lib/api/portfolio-contract.test.ts
- [x] T007 Run the T004-T006 focused suites and record the expected red failures in .superpowers/sdd/2026-08-27-usd-only-benchmark-management/progress.md

**Checkpoint**: Red contracts exist for USD rendering, market refresh, and benchmark commands.

---

## Phase 3: User Story 1 - Trust a USD-Only Portfolio (Priority: P1) - MVP

**Goal**: Every accepted, calculated, persisted, and displayed financial value is USD; no
operational TRY/FX or data-quality-note path remains.

**Independent Test**: Load and edit a golden USD portfolio and verify all strict responses and
dashboard regions work without any FX input, field, request, control, value, or quality-note
section.

### Tests for User Story 1

- [x] T008 [P] [US1] Add failing USD-only portfolio, dividend, money, and quality tests in tests/unit/domain/portfolio/portfolio.test.ts, tests/unit/domain/portfolio/dividends.test.ts, tests/unit/domain/portfolio/money.test.ts, and tests/unit/domain/portfolio/quality.test.ts
- [x] T009 [P] [US1] Add failing orchestration tests without FX inputs in tests/unit/services/build-portfolio-analysis.test.ts, tests/unit/services/build-performance-series.test.ts, and tests/unit/services/market-data/ensure-observations.test.ts
- [x] T010 [P] [US1] Add failing strict USD route tests and remove exchange-rate expectations in tests/contract/portfolio-route.test.ts, tests/contract/portfolio-timeseries-route.test.ts, tests/contract/dividends-route.test.ts, and tests/contract/price-route.test.ts
- [x] T011 [P] [US1] Add failing USD-only dashboard tests in tests/components/dashboard/dashboard-shell.test.tsx, tests/components/dashboard/kpi-grid.test.tsx, tests/components/dashboard/assets-panel.test.tsx, tests/components/dashboard/overview-panel.test.tsx, tests/components/dashboard/dividends-panel.test.tsx, tests/components/dashboard/benchmarks-panel.test.tsx, and tests/components/dashboard/performance-explorer.test.tsx
- [x] T012 [US1] Run the T008-T011 focused suites and confirm failure is caused by surviving FX/TRY contracts rather than broken fixtures

### Implementation for User Story 1

- [x] T013 [US1] Remove FX types and calculations while preserving USD ledger/dividend semantics in src/domain/portfolio/types.ts, src/domain/portfolio/money.ts, src/domain/portfolio/quality.ts, src/domain/portfolio/portfolio.ts, and src/domain/portfolio/dividends.ts
- [x] T014 [US1] Remove FX repository, provider, hydration, and orchestration paths in src/services/portfolio/repositories.ts, src/services/portfolio/prisma-repositories.ts, src/services/portfolio/build-portfolio-analysis.ts, src/services/portfolio/build-performance-series.ts, src/lib/market-data/types.ts, src/lib/market-data/yahoo-provider.ts, src/services/market-data/ensure-observations.ts, src/services/market-data/observation-refresh-store.ts, src/services/market-data/prisma-observation-refresh-store.ts, and src/lib/yahoo-finance.ts
- [x] T015 [US1] Make portfolio, timeseries, and dividend routes plus DTO/client contracts strict USD-only and remove src/app/api/exchange-rate/route.ts in src/app/api/portfolio/route.ts, src/app/api/portfolio/timeseries/route.ts, src/app/api/dividends/route.ts, src/lib/api/portfolio-contract.ts, and src/lib/api/client.ts
- [x] T016 [US1] Make formatMoney and formatSignedMoney USD-only and remove currency query state in src/lib/format-financial.ts and src/hooks/use-dashboard-filters.ts
- [x] T017 [US1] Remove currency props and TRY copy in src/components/dashboard/dashboard-shell.tsx, src/components/dashboard/dashboard-header.tsx, src/components/dashboard/kpi-grid.tsx, src/components/dashboard/assets-panel.tsx, src/components/dashboard/overview-panel.tsx, src/components/dashboard/dividends-panel.tsx, src/components/dashboard/benchmarks-panel.tsx, src/components/dashboard/performance-explorer.tsx, src/components/events/withdrawal-form.tsx, and src/components/dashboard/transactions-panel.tsx; delete src/components/dashboard/currency-toggle.tsx, src/components/dashboard/quality-alert.tsx, and src/components/transaction-table.tsx
- [x] T018 [US1] Update golden USD fixtures and typed test repositories in tests/fixtures/golden-portfolio.ts, tests/helpers/golden-repositories.ts, tests/helpers/typed-golden-portfolio.ts, and tests/helpers/observation-refresh-store.ts
- [x] T019 [US1] Run USD-only unit, contract, component, typecheck, and lint gates and commit the verified vertical as refactor: make portfolio runtime USD only

**Checkpoint**: US1 is independently usable; all financial input and presentation is USD-only.

---

## Phase 4: User Story 2 - Manage Benchmark Comparisons (Priority: P1)

**Goal**: The authenticated owner can add, remove, reorder, and clear an optional benchmark list
without losing shared observations or accepting stale ownership state.

**Independent Test**: Add valid/invalid/duplicate symbols, exercise concurrent create, delete and
re-add, reorder by pointer and controls, force stale/foreign order, clear the list, reload twice,
and verify every dashboard comparison uses the confirmed order.

### Tests for User Story 2

- [x] T020 [P] [US2] Add failing market-validation tests for adjusted-close coverage and invalid-versus-provider classification in tests/unit/services/benchmark-market-validation.test.ts
- [x] T021 [P] [US2] Add failing PostgreSQL command tests for ownership, exact-set reorder, concurrent duplicates, empty persistence, and retained observations in tests/integration/postgres/benchmark-definition-commands.test.ts
- [x] T022 [P] [US2] Add failing authenticated OpenAPI contract tests for GET/POST/DELETE/PUT mappings in tests/contract/benchmark-routes.test.ts
- [x] T023 [US2] Run T020-T022 and confirm module/route absence produces the expected red state

### Implementation for User Story 2

- [x] T024 [US2] Add owner-scoped normalization, create, delete, dense reorder, and domain errors in src/services/portfolio/benchmark-definition-commands.ts
- [x] T025 [US2] Add adjusted-close coverage hydration and provider-error classification in src/services/portfolio/benchmark-market-validation.ts
- [x] T026 [US2] Extend repository interfaces and Prisma implementations for owner-scoped ordered definition commands in src/services/portfolio/repositories.ts and src/services/portfolio/prisma-repositories.ts
- [x] T027 [US2] Add strict benchmark schemas, response parsing, API errors, and query keys in src/lib/api/portfolio-contract.ts and src/lib/api/client.ts
- [x] T028 [US2] Add uncached authenticated list/create/delete/reorder handlers matching contracts/benchmarks.openapi.yaml in src/app/api/benchmarks/route.ts, src/app/api/benchmarks/[id]/route.ts, and src/app/api/benchmarks/order/route.ts
- [x] T029 [US2] Run benchmark unit, PostgreSQL, contract, typecheck, and lint gates and commit as feat: add owner-scoped benchmark commands

### UI for User Story 2

- [x] T030 [P] [US2] Add failing hook tests for optimistic order, rollback, conflict reload, and invalidation in tests/unit/hooks/use-benchmark-definitions.test.tsx
- [x] T031 [P] [US2] Add failing manager component tests for add/remove/drag/move/empty/error/pending states in tests/components/dashboard/benchmark-manager.test.tsx
- [x] T032 [P] [US2] Add failing desktop, mobile, keyboard, persistence, and no-reseed journeys in tests/e2e/benchmark-management.spec.ts
- [x] T033 [US2] Implement one ordered benchmark query/mutation cache boundary in src/hooks/use-benchmark-definitions.ts
- [x] T034 [US2] Implement the responsive drag plus accessible move-control manager in src/components/dashboard/benchmark-manager.tsx
- [x] T035 [US2] Integrate management, confirmed order, and purposeful empty states in src/components/dashboard/benchmarks-panel.tsx, src/components/dashboard/dashboard-shell.tsx, and src/components/dashboard/performance-explorer.tsx
- [x] T036 [US2] Run hook, component, E2E, typecheck, and lint gates and commit as feat: add benchmark management experience

**Checkpoint**: US2 works independently with a valid empty list and consistent comparison order.

---

## Phase 5: User Story 3 - Compare Financially Fair Alternatives (Priority: P2)

**Goal**: Benchmarks receive only external USD capital timing and their own adjusted total return.

**Independent Test**: A deterministic fixture with real cash dividend, real DRIP, benchmark
distribution, and non-trading-day contribution proves no real dividend transfer, exactly-once
benchmark income, and no synthetic commission.

### Tests and Implementation for User Story 3

- [x] T037 [P] [US3] Add failing benchmark-flow tests for cash dividend, DRIP, adjusted-close distribution, and non-trading-day timing in tests/unit/domain/portfolio/benchmark.test.ts
- [x] T038 [P] [US3] Add failing performance-series regression coverage for ordered empty and nonempty alternatives in tests/unit/services/build-performance-series.test.ts
- [x] T039 [US3] Preserve pure-adjusted-close external-flow-only simulation in src/domain/portfolio/benchmark.ts and src/services/portfolio/build-performance-series.ts
- [x] T040 [US3] Run golden benchmark and performance suites and commit as test: lock pure adjusted benchmark semantics

**Checkpoint**: US3 is financially deterministic and cannot copy real dividends into alternatives.

---

## Phase 6: User Story 4 - Cancel Without Losing Audit History (Priority: P2)

**Goal**: Product language clearly communicates cancellation and recovery while immutable reversal
mechanics remain unchanged.

**Independent Test**: Cancel an eligible event, verify clear labels/explanation/status and
calculation exclusion, then force a failure and verify confirmed state plus retry.

### Tests for User Story 4

- [x] T041 [P] [US4] Add failing cancellation-label and audit-explanation tests in tests/components/dashboard/transactions-panel.test.tsx and tests/components/events/event-dialog.test.tsx
- [x] T042 [P] [US4] Add failing localized retry tests for transaction and affected dashboard regions in tests/components/dashboard/dashboard-shell.test.tsx and tests/components/dashboard/data-region-state.test.tsx

### Implementation for User Story 4

- [x] T043 [US4] Replace user-facing reversal terminology with cancellation language while preserving command/schema names in src/components/dashboard/transactions-panel.tsx and src/components/events/event-dialog.tsx
- [x] T044 [US4] Add recoverable localized retry and confirmed-state behavior in src/components/dashboard/data-region-state.tsx, src/components/dashboard/dashboard-shell.tsx, src/hooks/use-portfolio-analysis.ts, src/hooks/use-portfolio-timeseries.ts, and src/hooks/use-dividend-summary.ts
- [x] T045 [US4] Run cancellation, localized-error, calculation-regression, typecheck, and lint gates and commit as fix: clarify cancellation and retry states

**Checkpoint**: US4 is understandable without changing immutable audit semantics.

---

## Phase 7: Polish, Migration, and Production Acceptance

**Purpose**: Remove legacy persistence safely, strengthen restore proof, and produce loaded
production evidence for all stories.

- [x] T046 Add failing Prisma migration and retained-data preservation tests in tests/integration/postgres/migrations.test.ts and tests/integration/postgres/backup.test.ts
- [x] T047 Add a same-count retained-row corruption negative test using a shared full-row digest in tests/integration/postgres/backup.test.ts
- [x] T048 Implement the FxObservation-only migration in prisma/schema.prisma and prisma/migrations/20260827_drop_fx_observation/migration.sql
- [x] T049 Implement stable full-row retained fingerprints in scripts/db-fingerprint.sql and use them in scripts/db-restore-smoke.sh
- [x] T050 Update restore and rollback procedure in docs/runbooks/production-cutover.md and specs/004-market-data-hydration/quickstart.md without marking visual acceptance complete
- [x] T051 Run migration, backup/restore, negative-corruption, full unit, integration, contract, component, E2E, lint, typecheck, build, and diff-check gates and commit as chore: drop legacy FX persistence safely
- [x] T052 [P] Add credential-from-environment production Playwright configuration in playwright.production.config.ts
- [x] T053 [P] Add loaded overview, holdings, manager, no-TRY, no-quality-note, no-skeleton, and no-overflow assertions in tests/e2e/production-acceptance.spec.ts
- [x] T054 Run speckit-converge and speckit-analyze, implement appended work, and require zero critical/high inconsistencies in specs/005-usd-only-benchmark-management/tasks.md
- [x] T055 Create and verify a fresh production dump/checksum, rollback image, temporary restore, retained fingerprints, USD totals, dividend totals, benchmark order, and expected FX row count; record redacted evidence in docs/runbooks/production-cutover.md
- [x] T056 Deploy the exact reviewed commit, apply the versioned migration, preserve 127.0.0.1:55437, and rollback on migration/health/auth/reconciliation failure using docs/runbooks/production-cutover.md
- [x] T057 Verify repeated authenticated USD-only API hashes, benchmark order, holdings, lifetime/YTD dividends, absence of exchange-rate traffic, and loopback/tunnel database exposure in specs/005-usd-only-benchmark-management/quickstart.md
- [x] T058 Capture and inspect six loaded desktop/mobile overview, holdings, and benchmark-manager screenshots under .artifacts/production-acceptance/
- [x] T059 Mark specs/004-market-data-hydration/tasks.md T043/T044 complete only after T049 and T058 pass, then record exact commit/image/dump/hash/timestamp evidence in specs/005-usd-only-benchmark-management/quickstart.md
- [x] T060 Request final code review, resolve validated findings with TDD, rerun all affected gates, and commit production evidence without merging

---

## Phase 8: Final Broad-Review Remediation

**Purpose**: Resolve the four validated Important findings against the reviewed USD-only feature.

- [x] T061 Localize typed benchmark unavailability across portfolio/performance services, strict DTOs, routes, benchmark/KPI/chart regions, and initial-load component/E2E coverage without promoting benchmark-only failures to a global error
- [x] T062 Serialize create/delete/reorder per owner, compact deletion order, return typed stale conflicts under add/delete races, and guard rapid duplicate manager actions with PostgreSQL and component coverage
- [x] T063 Align benchmark create and reorder validation responses to HTTP 422 in contracts/benchmarks.openapi.yaml and parsed contract assertions, with no contradictory benchmark-validation 400 mapping
- [x] T064 Reconcile README.md, approved-design status, quickstart whitespace, T001-T051 evidence checkboxes, and final source/doc/diff truth gates

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies.
- **Foundational (Phase 2)**: Depends on Setup and blocks story implementation.
- **US1 (Phase 3)**: Depends on Foundational and produces USD-only shared contracts.
- **US2 (Phase 4)**: Depends on US1 repository/DTO contracts.
- **US3 (Phase 5)**: Depends on US1 USD-only calculation signatures; otherwise independently
  testable.
- **US4 (Phase 6)**: Depends on US1 formatter/component signatures; immutable command semantics are
  independent.
- **Polish (Phase 7)**: Depends on all four stories and blocks production acceptance.

### User Story Dependency Graph

```text
Setup -> Foundational -> US1 -> US2
                           |--> US3
                           `--> US4
US2 + US3 + US4 -> Migration/Production Acceptance -> Final Review
```

### Within Each Story

- Write focused tests and confirm their expected red state before implementation.
- Domain/model changes precede services; services precede route/UI integration.
- Preserve unrelated working-tree changes and commit only the story's reviewed files.
- Run the story's focused gates before moving to the next implementation group.

### Parallel Opportunities

- T002 and T003 inspect separate evidence surfaces.
- T004-T006, T008-T011, T020-T022, T030-T032, T037-T038, T041-T042, and T052-T053
  touch independent test or configuration files.
- The SDD controller intentionally dispatches one implementer at a time despite these file-level
  opportunities, then performs task review before the next group.

## Parallel Example: User Story 2

```text
Task: T020 benchmark market-validation unit tests
Task: T021 PostgreSQL benchmark command tests
Task: T022 benchmark route contract tests
```

After those tests exist and fail for the intended reasons, execute T024-T028 sequentially because
they share command and contract interfaces. UI tests T030-T032 can then be prepared independently
before T033-T035 implementation.

## Implementation Strategy

### MVP First

1. Complete Setup and Foundational contracts.
2. Complete US1 USD-only vertical.
3. Stop and validate that all financial entry, calculation, API, and display paths work in USD
   without FX.

### Incremental Delivery

1. USD-only MVP.
2. Owner-scoped benchmark commands and responsive manager.
3. Locked financial benchmark semantics.
4. Clear cancellation and localized recovery.
5. Reversible schema removal and production evidence.

### SDD Group Mapping

- **Implementation Task 1**: T004-T019 and T037-T040
- **Implementation Task 2**: T020-T029
- **Implementation Task 3**: T030-T036
- **Implementation Task 4**: T041-T045
- **Implementation Task 5**: T046-T051
- **Implementation Task 6**: T052-T060
- T037-T040 are mandatory in Implementation Task 1 after the USD-only signatures are established;
  they cannot be skipped or deferred conditionally.

## Notes

- `[P]` marks file-level independence, not permission for concurrent implementers.
- Every mutation derives owner identity from the session; clients never submit `userId`.
- Removing a definition never removes shared market observations.
- Keep 004 T043/T044 unchecked until strong restore proof and loaded screenshots actually pass.
- Do not push or merge until production evidence and final review are complete and the owner
  authorizes the external action.
