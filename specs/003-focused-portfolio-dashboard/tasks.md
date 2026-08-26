# Tasks: Focused Portfolio Dashboard

**Input**: [spec.md](spec.md), [plan.md](plan.md), [research.md](research.md),
[data-model.md](data-model.md), and [UI state contract](contracts/ui-state-contract.md)

**Tests**: Mandatory. Component and browser tests must demonstrate failure before the matching UI
implementation.

## Phase 1: Setup

- [x] T001 Continue the npm/package-lock standard from features 001/002 and add Testing Library, user-event, jest-dom, and Playwright scripts/configuration to package.json, vitest.config.ts, and playwright.config.ts
- [x] T002 Run npx shadcn@latest docs for every used component (card, button, badge, alert, skeleton, tabs, toggle-group, dialog, drawer, field, empty, spinner, input-group, table, chart, dropdown-menu, alert-dialog, separator, and tooltip) and record the resolved documentation URLs in specs/003-focused-portfolio-dashboard/research.md
- [x] T003 Add missing shadcn field, empty, spinner, and input-group components with npx shadcn@latest add and review every generated file under src/components/ui/
- [x] T004 [P] Configure Desktop Chrome, 390x844 mobile, keyboard, and reduced-motion projects in playwright.config.ts

## Phase 2: Foundational UI Contracts

- [x] T005 [P] Write failing decimal-string parse and response validation tests in tests/unit/lib/api/portfolio-contract.test.ts
- [x] T006 Implement typed feature-001 response parsing without financial recomputation in src/lib/api/portfolio-contract.ts
- [x] T007 [P] Write failing loading, empty, fresh, stale, partial, error, and mutation-success state tests in tests/components/dashboard/data-region-state.test.tsx
- [x] T008 Implement shared QueryProvider, authenticated fetch wrapper, and stable keys in src/app/providers.tsx and src/lib/api/client.ts
- [x] T009 Implement scoped summary, timeseries, dividend, and event query hooks in src/hooks/use-portfolio-analysis.ts and src/hooks/use-portfolio-timeseries.ts
- [x] T010 Implement DashboardSkeleton and QualityAlert using shadcn Skeleton, Alert, Badge, and Empty in src/components/dashboard/dashboard-skeleton.tsx and quality-alert.tsx

**Checkpoint**: Every asynchronous region can render each state without using a numeric zero as a
fallback.

## Phase 3: User Story 1 - Understand the Portfolio at a Glance (P1) MVP

**Independent Test**: Four primary cards, USD/TRY toggle, freshness, and real-vs-primary series work
at desktop and mobile sizes.

- [x] T011 [P] [US1] Write failing metric-card value, status, method-link, and unavailable tests in tests/components/dashboard/metric-card.test.tsx
- [x] T012 [P] [US1] Write failing four-card order and currency-switch tests in tests/components/dashboard/kpi-grid.test.tsx
- [x] T013 [US1] Implement reusable full-composition MetricCard in src/components/dashboard/metric-card.tsx
- [x] T014 [US1] Implement current value, contribution/commission, lifetime/YTD dividend, and primary benchmark cards in src/components/dashboard/kpi-grid.tsx
- [x] T015 [US1] Implement accessible USD/TRY ToggleGroup and filter URL state in src/components/dashboard/currency-toggle.tsx and src/hooks/use-dashboard-filters.ts
- [x] T016 [US1] Implement header, last-update state, refresh action, and primary navigation in src/components/dashboard/dashboard-header.tsx
- [x] T017 [US1] Compose the responsive shell and overview in src/components/dashboard/dashboard-shell.tsx and overview-panel.tsx
- [x] T018 [US1] Replace the monolithic content of src/app/page.tsx with the thin dashboard shell boundary

**Checkpoint**: The daily overview is usable even when all detail tabs are deferred.

## Phase 4: User Story 2 - Explore Portfolio and Benchmark Performance (P2)

**Independent Test**: Value/return, currency, range, benchmark series, markers, and methodology
detail remain consistent.

- [x] T019 [P] [US2] Write failing chart filter, coverage, marker, tooltip, and quality-state tests in tests/components/dashboard/performance-explorer.test.tsx
- [x] T020 [P] [US2] Write failing benchmark metric/method table tests in tests/components/dashboard/benchmarks-panel.test.tsx
- [x] T021 [US2] Implement dynamically loaded Recharts value/return explorer and event markers in src/components/dashboard/performance-explorer.tsx
- [x] T022 [US2] Implement AssetsPanel open-position cards/table in src/components/dashboard/assets-panel.tsx
- [x] T023 [US2] Implement pure-method explanation and benchmark comparison table/cards in src/components/dashboard/benchmarks-panel.tsx
- [x] T024 [US2] Add Overview, Assets, Dividends, Benchmark, and Transactions TabsList composition to src/components/dashboard/dashboard-shell.tsx

**Checkpoint**: Benchmark exploration passes with fixture APIs and no local financial formulas.

## Phase 5: User Story 3 - Review Dividend Income (P3)

**Independent Test**: Lifetime, YTD, monthly, symbol, type, gross, withholding, net, USD, and TRY
views reconcile under every filter.

- [x] T025 [P] [US3] Write failing headline/breakdown reconciliation and legacy-net tests in tests/components/dashboard/dividends-panel.test.tsx
- [x] T026 [US3] Implement dividend filter and view-model mapping in src/hooks/use-dividend-summary.ts
- [x] T027 [US3] Implement lifetime/YTD cards, monthly chart, symbol/type breakdown, and event list in src/components/dashboard/dividends-panel.tsx
- [x] T028 [US3] Add accessible textual chart summary and unknown gross/withholding states to src/components/dashboard/dividends-panel.tsx

**Checkpoint**: The lifetime dividend card and every visible subtotal reconcile exactly.

## Phase 6: User Story 4 - Record and Correct Activity Efficiently (P4)

**Independent Test**: Combined investment, DRIP, cash dividend, sale, withdrawal, validation, and
reversal flows work with keyboard and mobile viewport.

- [ ] T029 [P] [US4] Write failing draft preservation, field error, and request mapping tests in tests/components/events/event-forms.test.tsx
- [ ] T030 [US4] Implement accessible Dialog/Drawer routing by event type in src/components/events/event-dialog.tsx
- [ ] T031 [US4] Implement linked USD DEPOSIT plus BUY FieldGroup form in src/components/events/investment-form.tsx
- [ ] T032 [US4] Refactor DRIP/cash gross-withholding-net form into src/components/events/dividend-form.tsx and retire src/components/dividend-form.tsx after parity
- [ ] T033 [US4] Implement available-quantity-aware sale form in src/components/events/sale-form.tsx
- [ ] T034 [US4] Implement available-cash-aware withdrawal form in src/components/events/withdrawal-form.tsx
- [ ] T035 [US4] Implement responsive event history and reversal AlertDialog in src/components/dashboard/transactions-panel.tsx
- [ ] T036 [US4] Scope TanStack Query invalidation to affected summary, series, dividend, and event keys in src/components/events/event-dialog.tsx

## Phase 7: Accessibility, Responsive, and Visual QA

- [ ] T037 [P] Add desktop overview, benchmark, and dividend journeys to tests/e2e/dashboard-desktop.spec.ts
- [ ] T038 [P] Add 390x844 overflow, Drawer, tab, chart-filter, and event journeys to tests/e2e/dashboard-mobile.spec.ts
- [ ] T039 [P] Add combined investment, dividend, sale, withdrawal, validation, and reversal journeys to tests/e2e/event-entry.spec.ts
- [ ] T040 Add keyboard-only, reduced-motion, focus-visible, and non-color status assertions to the Playwright accessibility project
- [ ] T041 Compare 1440x900 and 390x844 implementation screenshots side-by-side with the approved A artifact and fix mismatches in src/app/globals.css and dashboard components
- [ ] T042 Run component tests, e2e projects, typecheck, lint, production build, and all assertions in quickstart.md
- [ ] T043 Add and pass an observed usability test proving a signed-in user can identify current value, contribution, lifetime dividends, and primary benchmark comparison within 10 seconds in tests/e2e/dashboard-usability.spec.ts
- [ ] T044 Add and pass a timed Playwright test proving linked USD DEPOSIT plus BUY entry can be completed in under 60 seconds in tests/e2e/event-entry.spec.ts

## Dependencies and Execution Order

- T001-T010 block all user stories.
- US1 is the UI MVP and establishes shell/card composition.
- US2 and US3 may proceed after US1 shell boundaries.
- US4 depends on query infrastructure but can develop forms in parallel with US2/US3.
- T037-T044 require all selected story checkpoints.

## Parallel Opportunities

- T001/T004, T005/T007, T011/T012, T019/T020, T025/T029, and T037-T039 touch separate files.
- Assets, dividends, benchmarks, and event forms are separate components after the shell exists.

## MVP Scope

Phases 1-3 deliver the approved A overview with correct four-card hierarchy and mobile behavior.
Benchmark, dividend detail, and entry workflows are added only after that checkpoint remains green.
