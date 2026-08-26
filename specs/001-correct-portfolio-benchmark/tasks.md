# Tasks: Correct Portfolio and Pure Benchmark

**Input**: [spec.md](spec.md), [plan.md](plan.md), [research.md](research.md),
[data-model.md](data-model.md), [portfolio API contract](contracts/portfolio-v2.openapi.yaml)

**Tests**: Mandatory. For every behavior task, run the named test and observe the expected failure
before implementation.

## Phase 1: Setup

- [X] T001 Standardize the repository on npm, add decimal.js, Vitest, coverage, and test scripts to package.json, generate package-lock.json, verify install/build, and only then remove bun.lock
- [X] T002 [P] Configure deterministic Node and jsdom projects in vitest.config.ts
- [X] T003 [P] Create manually verified events, observations, and expected outputs in tests/fixtures/golden-portfolio.ts

## Phase 2: Foundational Domain Contracts

- [ ] T004 [P] Write failing precision and serialization tests in tests/unit/domain/portfolio/money.test.ts
- [ ] T005 Implement Money, Price, Quantity, FxRate, rounding, and decimal JSON helpers in src/domain/portfolio/money.ts
- [ ] T006 [P] Write failing exact-date, next-trading-day, prior-valuation-date, stale, and missing tests in tests/unit/domain/portfolio/quality.test.ts
- [ ] T007 Implement tagged observation selection and QualityIssue types in src/domain/portfolio/quality.ts
- [ ] T008 Define CapitalFlow, Trade, DividendEvent, observation, position, and analysis interfaces in src/domain/portfolio/types.ts
- [ ] T009 Define source-event and market-data repository interfaces in src/services/portfolio/repositories.ts

**Checkpoint**: Domain values and data-quality selection work without Prisma or network access.

## Phase 3: User Story 1 - Trust the Real Portfolio Return (P1) MVP

**Independent Test**: Golden real portfolio matches contribution, commission, lots, cash, USD
value, historical TRY contribution, current TRY value, and return.

- [ ] T010 [P] [US1] Write failing FIFO BUY/SELL/DRIP and oversell tests in tests/unit/domain/portfolio/lots.test.ts
- [ ] T011 [P] [US1] Write failing USD contribution, commission, cash, and historical TRY tests in tests/unit/domain/portfolio/portfolio.test.ts
- [ ] T012 [US1] Implement deterministic FIFO lot transitions in src/domain/portfolio/lots.ts
- [ ] T013 [US1] Implement real portfolio valuation and TRY attribution in src/domain/portfolio/portfolio.ts
- [ ] T014 [US1] Implement source normalization and analysis orchestration in src/services/portfolio/build-portfolio-analysis.ts
- [ ] T015 [US1] Write the failing authenticated portfolio response integration test in tests/integration/portfolio-analysis.test.ts
- [ ] T016 [US1] Replace calculation logic in src/app/api/portfolio/route.ts with buildPortfolioAnalysis and decimal-string responses
- [ ] T017 [US1] Write failing authenticated validation, ownership, exact-date FX, and idempotency tests for POST /api/capital-flows in tests/contract/capital-flows-api.test.ts
- [ ] T018 [US1] Implement authenticated POST /api/capital-flows with decimal-string input, user ownership, and explicit DEPOSIT/WITHDRAWAL semantics in src/app/api/capital-flows/route.ts
- [ ] T019 [US1] Write failing portfolio-v2 contract and atomic linked USD DEPOSIT plus BUY request tests, including rollback on either invalid leg, in tests/contract/transactions-api.test.ts and tests/integration/linked-investment.test.ts
- [ ] T020 [US1] Implement the atomic linked investment command and authenticated endpoint in src/services/portfolio/record-investment.ts and src/app/api/transactions/route.ts

**Checkpoint**: US1 passes independently with no benchmark selected.

## Phase 4: User Story 2 - Compare Pure Alternatives Fairly (P2)

**Independent Test**: Removing real dividends does not change a benchmark built from identical
capital flows and adjusted observations.

- [ ] T021 [P] [US2] Write failing pure contribution, normal commission, ignored DRIP/dividend, sale, withdrawal, and effective-date tests in tests/unit/domain/portfolio/benchmark.test.ts
- [ ] T022 [P] [US2] Write failing Yahoo raw-close/adjusted-close mapping tests in tests/unit/lib/market-data/yahoo-provider.test.ts
- [ ] T023 [US2] Implement pure adjusted-close benchmark simulation in src/domain/portfolio/benchmark.ts
- [ ] T024 [US2] Implement typed market observation mapping in src/lib/market-data/types.ts and src/lib/market-data/yahoo-provider.ts
- [ ] T025 [US2] Add benchmark orchestration and signed comparisons to src/services/portfolio/build-portfolio-analysis.ts
- [ ] T026 [US2] Write and pass portfolio-v2 contract tests in tests/contract/portfolio-api.test.ts

**Checkpoint**: US1 and US2 pass with provider calls replaced by fixtures.

## Phase 5: User Story 3 - Understand Dividend Income (P3)

**Independent Test**: Lifetime, YTD, symbol, type, gross, withholding, net, USD, and historical TRY
totals reconcile without changing external capital.

- [ ] T027 [P] [US3] Write failing DRIP/cash, legacy-net, withholding, calendar-year, and no-double-count tests in tests/unit/domain/portfolio/dividends.test.ts
- [ ] T028 [US3] Implement dividend validation, aggregation, and reconciliation in src/domain/portfolio/dividends.ts
- [ ] T029 [US3] Add dividend summary output to src/services/portfolio/build-portfolio-analysis.ts
- [ ] T030 [US3] Implement authenticated dividend summary GET behavior in src/app/api/dividends/route.ts
- [ ] T031 [US3] Add mixed-year dividend integration assertions to tests/integration/portfolio-analysis.test.ts

**Checkpoint**: US3 totals reconcile to the source-event fixture exactly.

## Phase 6: User Story 4 - Inspect Return Meaning and Data Quality (P4)

**Independent Test**: Simple return, XIRR, TWR, stale/fallback/missing status, and observation dates
match the golden fixture.

- [ ] T032 [P] [US4] Write failing XIRR convergence/precondition and TWR subperiod tests in tests/unit/domain/portfolio/returns.test.ts
- [ ] T033 [US4] Implement bracketed XIRR and external-flow-split TWR in src/domain/portfolio/returns.ts
- [ ] T034 [US4] Write failing daily series, event-marker, and missing-data tests in tests/unit/services/build-performance-series.test.ts
- [ ] T035 [US4] Implement reproducible time-series orchestration in src/services/portfolio/build-performance-series.ts
- [ ] T036 [US4] Replace src/app/api/portfolio/timeseries/route.ts calculations with the new series service

## Phase 7: Polish and Removal

- [ ] T037 [P] Update API methodology and decimal-string documentation in README.md
- [ ] T038 Add and pass a fixture-backed performance test proving the complete portfolio analysis response is produced in under 1 second in tests/performance/portfolio-analysis.test.ts
- [ ] T039 Run all feature-001 tests, typecheck, lint, and production build using specs/001-correct-portfolio-benchmark/quickstart.md
- [ ] T040 Remove src/lib/portfolio-engine.ts only after parity and import scans prove no remaining consumers

## Dependencies and Execution Order

- T001-T003 → T004-T009 → US1.
- US2 depends on T007-T009 but not on the US1 route.
- US3 depends on T008 and T013.
- US4 depends on US1-US3 domain outputs.
- T017-T020 require the PostgreSQL persistence primitives in feature 002 before production wiring.
- T038-T040 require every story checkpoint.

## Parallel Opportunities

- T002/T003, T004/T006, T010/T011, T021/T022, and T027/T032 touch separate files.
- Once T009 is complete, benchmark provider mapping can proceed while real-portfolio tests run.

## MVP Scope

Phases 1-3 deliver a trustworthy real portfolio and correct historical TRY return. Do not expose
new benchmark or dividend UI until their own checkpoints pass.
