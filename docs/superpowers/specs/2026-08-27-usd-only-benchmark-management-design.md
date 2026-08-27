# USD-Only Portfolio and User-Managed Benchmarks

**Date:** 2026-08-27  
**Status:** Approved in conversation; awaiting written-spec review  
**Scope classification:** Architectural

## 1. Purpose

The dashboard will use USD as its only accounting and presentation currency. Users will be able
to add, remove, and reorder their own benchmark symbols without the application restoring a
fixed default list. The change also removes the ambiguous data-quality panel and replaces the
user-facing reversal terminology with an understandable cancellation flow.

This design preserves the existing immutable financial-event ledger, the existing USD source
events, lifetime and year-to-date dividend totals, and the pure adjusted-total-return benchmark
methodology.

## 2. Goals

- Remove TRY conversion from the UI, API contracts, domain calculations, market-data refresh,
  persistence schema, tests, and user-facing copy.
- Keep every capital flow, trade, dividend, valuation, and chart value denominated in USD.
- Let each authenticated user add, remove, and reorder benchmark symbols.
- Permit an empty benchmark list and never silently reseed default benchmarks after user edits.
- Retain shared market observations when a benchmark definition is removed.
- Make transaction cancellation understandable without deleting ledger history.
- Preserve deterministic benchmark calculations and production rollback capability.
- Close the outstanding backup-fingerprint and visual-acceptance review findings before merge.

## 3. Non-Goals

- Converting or importing TRY-denominated source transactions. Production source events are
  already USD-denominated.
- Copying the real portfolio's cash-dividend or DRIP events into benchmark portfolios.
- Supporting multiple benchmark methodologies or editing a new benchmark's display name.
- Deleting cached market observations merely because no active benchmark currently uses them.
- Physically deleting or editing historical source events through the cancellation UI.

## 4. Financial Semantics

### 4.1 Real portfolio

Capital flows, trade prices, commissions, dividend amounts, reinvestment prices, position values,
gains, contributions, and displayed totals are USD values. DRIP events continue to increase the
real holding quantity using their recorded reinvested quantity. Cash dividends continue to affect
cash according to the current ledger rules. Lifetime and year-to-date net dividend totals remain
separate dashboard metrics.

### 4.2 Benchmarks

Each active benchmark represents the counterfactual in which every external USD capital flow was
applied to that benchmark on the same market date. Real-portfolio buys, sells, cash dividends, and
DRIP events are not copied into a benchmark.

Benchmark valuation uses the benchmark instrument's adjusted close. Splits and the benchmark's own
distributions are therefore represented once as total return. No synthetic DRIP purchase and no
synthetic commission is added. The supported methodology remains `pure-adjusted-close`.

Removing a benchmark removes only the user's `BenchmarkDefinition`. Its `MarketObservation` rows
remain a shared cache. Re-adding the same symbol can reuse retained observations and refresh only
the missing or stale range.

## 5. Architecture

### 5.1 USD-only vertical removal

USD becomes the only value path rather than a UI default. The implementation removes:

- `FxObservation` from Prisma and PostgreSQL;
- the USD/TRY Yahoo provider and FX refresh/store interfaces;
- FX repository methods and domain types;
- TRY amounts, returns, dates, quality subjects, and optional fields from API schemas and DTOs;
- the exchange-rate route;
- currency query state, toggles, conditional formatting, and TRY copy;
- obsolete FX fixtures, migrations assumptions, and tests.

Structured market-data failures for USD prices remain available for logging and relevant inline
error states. Removing the "Veri kalitesi notu" panel does not permit fabricated or silently
substituted values.

### 5.2 Benchmark management boundary

A focused benchmark-definition service owns normalization, authorization, uniqueness, creation,
deletion, and ordering. Dashboard calculations continue to consume an ordered, read-only list of
definitions through the repository abstraction. Market-data validation and hydration remain in
the market-data service rather than being duplicated in the UI.

The API surface is:

- `GET /api/benchmarks`: return the authenticated user's ordered definitions;
- `POST /api/benchmarks`: normalize and validate a symbol, verify/hydrate its USD price history,
  and append a definition;
- `DELETE /api/benchmarks/[id]`: delete an owned definition only;
- `PUT /api/benchmarks/order`: atomically apply the complete ordered list of owned definition IDs.

New definitions use the normalized symbol as their initial display name. Existing migrated display
names are retained. Renaming is outside this scope.

### 5.3 Ownership and concurrency

Every mutation derives `userId` from the authenticated session; clients never submit an owner ID.
The existing `(userId, symbol)` uniqueness constraint remains authoritative. Duplicate concurrent
creates return a conflict response without creating two definitions.

The ordering request contains the full current set of definition IDs. The server verifies that the
set exactly matches the authenticated user's definitions, rejects foreign, missing, or extra IDs,
and updates dense zero-based `sortOrder` values in one database transaction. A stale list returns a
conflict response and the client reloads the authoritative list.

## 6. UI and Interaction Design

The benchmark panel gains a clearly labeled `Benchmarkları Yönet` action. It opens a responsive
dialog on desktop and a mobile-appropriate sheet or full-width dialog on narrow screens, using the
project's existing component language.

The manager contains:

- a symbol field and `Ekle` action;
- the ordered active list with symbol, retained display name, drag handle, accessible move-up and
  move-down controls, and `Kaldır` action;
- an explicit empty state explaining that benchmark comparisons are optional;
- pending states that disable only the affected action;
- inline messages for invalid format, duplicate symbol, missing Yahoo data, authorization conflict,
  or refresh failure.

Drag-and-drop is not the only ordering mechanism. Keyboard and touch users can use the move
controls. A successful mutation invalidates the benchmark definitions, portfolio analysis, and
performance-series queries so the table, primary benchmark KPI, and chart agree. A failed mutation
keeps or restores the last confirmed list and offers retry where appropriate.

With no benchmarks, the benchmark table and comparison series show a purposeful empty state. The
application does not select or recreate a default primary benchmark.

The dashboard header no longer contains a currency toggle or TRY description. All monetary labels
that need a unit say USD. `formatMoney` becomes USD-only.

The quality alert component and its dashboard placement are removed. A missing required price is
shown in the affected dashboard region with the symbol/date context and a retry action; noncritical
diagnostic metadata stays internal.

User-facing transaction terminology changes as follows:

- `Tersle` becomes `İptal Et`;
- `Terslendi` becomes `İptal Edildi`;
- `Tersleme nedeni` becomes `İptal nedeni`;
- the confirmation explains that the record is retained for audit history but excluded from all
  portfolio calculations.

Internal command and database names may retain "reversal" because they accurately describe the
immutable-ledger mechanism and are not exposed to the user.

## 7. Error Handling

- Invalid or unsupported benchmark symbols return a validation response with a Turkish, field-level
  message; they never create a definition.
- Provider failure is distinguished from an invalid symbol so a temporary Yahoo outage does not
  tell the user that a valid symbol is wrong.
- Duplicate definitions return HTTP 409 and identify the normalized symbol.
- Stale reorder sets return HTTP 409; the client reloads instead of overwriting a newer list.
- Unauthorized or foreign IDs are not disclosed and return the standard not-found/forbidden policy
  used by the application.
- A benchmark deletion succeeds even though shared market observations remain.
- Dashboard-wide generic calculation failure remains a last resort. Expected missing-data errors
  are localized to the relevant KPI, table, or chart with no numeric fallback.

## 8. Migration and Production Safety

The schema migration drops `FxObservation`. No USD source-event row is transformed or deleted. A
production preflight records counts and full ordered digests for users, capital flows, trades,
dividends, benchmark definitions, and market observations, and records the expected FX row count
that will be intentionally removed.

Before migration:

1. Create and checksum a fresh PostgreSQL custom-format dump.
2. Record the current application image as the rollback image.
3. Verify all financial source columns and values are USD-only and the current benchmark order is
   captured.
4. Abort on any schema/data condition not described by this design.

After migration and deployment, compare the retained-table digests and functional totals. The
database remains reachable for DBeaver only through `127.0.0.1:55437`; no new public listener is
introduced. Rollback restores both the previous image and the matching pre-migration dump.

## 9. Test Strategy

Implementation follows test-driven development. Tests are added or changed before production code.

### 9.1 Unit and contract tests

- USD-only domain results and API schemas contain no TRY/FX fields.
- Benchmark total return uses adjusted close and receives only external capital flows.
- Real cash dividends and DRIP events are never copied into benchmark cash flows.
- Symbol normalization, supported format, duplicate detection, and provider-error classification.
- Formatting and all user-facing cancellation labels are USD-only and unambiguous.

### 9.2 PostgreSQL integration tests

- Authenticated ownership boundaries for list/create/delete/reorder.
- Concurrent duplicate adds result in one definition.
- Empty lists stay empty and are not reseeded.
- Deleting and re-adding a definition retains/reuses market observations.
- Reorder is dense, atomic, and rejects stale, partial, extra, or foreign ID sets.
- The migration drops FX persistence while preserving all USD source and benchmark records.
- Backup/restore smoke compares stable, ordered full-row digests for `CapitalFlow`, `Trade`, and
  `DividendEvent`, including ownership, financial, audit, reversal, and idempotency fields.
- A negative restore test mutates one row without changing row count and proves the digest check
  fails.

### 9.3 UI and end-to-end tests

- Add, invalid add, duplicate add, remove, reorder, keyboard reorder, mobile controls, and empty list.
- Successful changes update the benchmark table, primary KPI, and performance graph.
- Failed changes preserve the last confirmed list and show actionable feedback.
- No TRY toggle, value, text, endpoint request, or quality-note section remains.
- Transaction cancellation uses the new labels and still excludes the event from calculations.
- Desktop and mobile production acceptance waits for loaded KPI, holdings, total dividends,
  benchmark table/empty state, and performance chart before capturing evidence. A skeleton is not
  accepted as a loaded result.

## 10. Acceptance Criteria

1. Repository-wide product code contains no operational TRY conversion or FX persistence path.
2. All displayed and accepted monetary values are USD.
3. The production user's USD events and dividend totals match the pre-migration fingerprints.
4. An authenticated user can add, remove, drag-reorder, keyboard-reorder, and clear benchmarks.
5. Removed benchmarks are not automatically restored; their market observations remain reusable.
6. Benchmark values include their own distributions exactly once through adjusted close and do not
   receive real-portfolio dividend events.
7. The data-quality note is absent; relevant missing-data failures are localized and actionable.
8. Transaction cancellation wording is clear while immutable audit history is preserved.
9. Full test, lint, typecheck, build, backup/restore, API, database exposure, and loaded desktop/mobile
   acceptance gates pass before merge.
10. Deployment is reversible using a verified dump and matching rollback image.

