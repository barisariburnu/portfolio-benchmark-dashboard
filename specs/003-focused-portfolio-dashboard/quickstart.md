# Quickstart Validation: Focused Portfolio Dashboard

## Prerequisites

- Features 001 and 002 API contracts available with deterministic seeded data
- Node.js 22 and project dependencies installed
- Playwright browser installed

## Component validation

1. Run `npm run test:components -- tests/components/dashboard`.
   Expected: KPI cards, filters, region states, dividend reconciliation, and accessible names pass.
2. Run `npm run test:components -- tests/components/events`.
   Expected: combined investment, DRIP, cash dividend, sale, and withdrawal drafts preserve input
   and map to the correct requests.
3. Run `npm run typecheck && npm run lint && npm run build`.
   Expected: all commands exit zero and chart modules remain dynamically split.

## End-to-end validation

1. Run `npm run test:e2e -- tests/e2e/dashboard-desktop.spec.ts`.
   Expected: four KPIs appear above details, filters remain consistent, and benchmark method opens.
2. Run `npm run test:e2e -- tests/e2e/dashboard-mobile.spec.ts`.
   Expected: the 390x844 flow has no page-level horizontal overflow and all tabs/actions work.
3. Run `npm run test:e2e -- tests/e2e/event-entry.spec.ts`.
   Expected: each event flow completes, invalid input remains visible, and successful mutation
   refreshes only affected resources.
4. Run the keyboard project.
   Expected: skip/navigation order, tabs, toggles, dialogs, drawers, forms, and dismissal work
   without pointer input.

## Visual comparison

At 1440x900 and 390x844, capture the implemented dashboard and compare it side-by-side with the
approved A — Focused Overview artifact. Check hierarchy, card geometry, spacing, type weight,
semantic states, chart labels, overflow, dialogs, and focus indicators. Fix visible mismatches
before production smoke testing.

## Required business assertions

- TRY contribution is not current-rate USD cost.
- Lifetime dividend equals visible symbol and type breakdowns.
- DRIP never changes a pure benchmark.
- Unavailable data is never shown as zero.
- Every headline exposes valuation/freshness context and method detail.
