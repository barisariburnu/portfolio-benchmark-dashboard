# Feature Specification: USD-Only Benchmark Management

**Feature Branch**: `codex/004-market-data-hydration`

**Created**: 2026-08-27

**Status**: Approved

**Input**: User description: "Make the portfolio USD-only, restore user-managed benchmark symbols, remove the data-quality note, clarify transaction cancellation, preserve dividend correctness, and keep production migration reversible."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Trust a USD-Only Portfolio (Priority: P1)

As the portfolio owner, I see and enter every financial value in USD so I can understand the
portfolio without hidden TRY conversions or exchange-rate dependencies.

**Why this priority**: A single accounting currency is the foundation for every other portfolio
value, chart, and comparison.

**Independent Test**: Load a portfolio with contributions, commissions, trades, cash dividends,
and reinvested dividends, then verify all accepted and displayed monetary values are USD and no
TRY or exchange-rate control, value, request, or quality-note section appears.

**Acceptance Scenarios**:

1. **Given** the owner has USD portfolio events, **When** the dashboard loads, **Then** totals,
   holdings, gains, contributions, dividends, and chart values are shown in USD only.
2. **Given** the owner records a capital flow or transaction, **When** the entry form is displayed
   and submitted, **Then** the amount is interpreted as USD without asking for a TRY amount or
   exchange rate.
3. **Given** a required USD market price is unavailable, **When** an affected dashboard region is
   calculated, **Then** that region identifies the affected symbol or date and offers a retry
   without inventing a numeric value.

---

### User Story 2 - Manage Benchmark Comparisons (Priority: P1)

As the portfolio owner, I can add, remove, reorder, or clear benchmark symbols so comparisons
reflect the alternatives I actually want to evaluate.

**Why this priority**: User-selected alternatives are the dashboard's central counterfactual
decision aid and fixed defaults do not represent the owner's intent.

**Independent Test**: Starting with any benchmark list, add a valid symbol, reject invalid and
duplicate symbols, reorder the list by pointer and move controls, remove all symbols, reload, and
verify the confirmed order and empty state persist without automatic defaults.

**Acceptance Scenarios**:

1. **Given** an authenticated owner and a supported symbol, **When** the owner adds it, **Then** the
   normalized symbol is appended once and becomes available to the comparison table and chart.
2. **Given** a symbol is invalid, duplicated, or temporarily cannot be checked, **When** add is
   attempted, **Then** no definition is created and the message distinguishes the applicable
   validation, duplicate, or temporary-data failure.
3. **Given** multiple benchmarks, **When** the owner reorders them by drag or accessible move
   controls, **Then** the table, primary comparison, and chart use the same confirmed order.
4. **Given** no active benchmarks, **When** the dashboard reloads, **Then** a purposeful optional-
   comparison empty state appears and no default benchmark is recreated or selected.
5. **Given** a benchmark was removed and later re-added, **When** its data is refreshed, **Then**
   retained shared market observations can be reused rather than being deleted with the definition.

---

### User Story 3 - Compare Financially Fair Alternatives (Priority: P2)

As the portfolio owner, I can compare my portfolio with each benchmark using the same external
USD capital timing while each alternative earns only its own total return.

**Why this priority**: Copying real dividends into alternatives would overstate them, while
ignoring benchmark distributions would understate them.

**Independent Test**: Use a deterministic history containing external contributions, real cash
dividends, real reinvested dividends, and benchmark distributions; verify benchmarks receive only
external capital flows and include their own distributions exactly once.

**Acceptance Scenarios**:

1. **Given** a real portfolio cash dividend or reinvested dividend, **When** benchmark value is
   calculated, **Then** that real event is not copied into any alternative.
2. **Given** a benchmark instrument distributes income or splits, **When** its total return is
   calculated, **Then** the effect is included exactly once through its total-return observations.
3. **Given** an external USD contribution occurs on a non-trading day, **When** a benchmark applies
   it, **Then** the first permitted subsequent trading observation is used.

---

### User Story 4 - Cancel Without Losing Audit History (Priority: P2)

As the portfolio owner, I can understand that cancelling a transaction excludes it from portfolio
calculations while retaining the original record for audit history.

**Why this priority**: Ambiguous reversal terminology can make an owner fear that historical
records are being edited or deleted.

**Independent Test**: Cancel an eligible transaction, inspect the confirmation and resulting
status, and verify the original remains visible in audit history but no longer affects calculated
portfolio values.

**Acceptance Scenarios**:

1. **Given** an eligible transaction, **When** the owner opens its action, **Then** the action and
   reason fields use clear cancellation language.
2. **Given** the owner confirms cancellation, **When** it completes, **Then** the status states that
   it was cancelled and explains that the record was retained but excluded from calculations.
3. **Given** cancellation fails temporarily, **When** the failure is shown, **Then** the confirmed
   transaction state remains intact and an actionable retry is available.

### Edge Cases

- Two concurrent requests add the same normalized symbol.
- A reorder request is based on a stale, partial, extra, duplicated, or foreign set of identifiers.
- A benchmark provider is temporarily unavailable for a valid symbol.
- The owner removes the primary or final remaining benchmark.
- A successful mutation is followed by a failed dashboard-data refresh.
- Required market history is missing for only one benchmark or one date range.
- A cancellation is requested for an already-cancelled or ineligible event.
- A retained row changes without changing a table's row count during backup/restore verification.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The product MUST accept, calculate, persist, and present portfolio financial values
  in USD only.
- **FR-002**: The product MUST NOT expose TRY amounts, TRY controls, exchange-rate values,
  exchange-rate requests, or exchange-rate quality subjects in operational user flows.
- **FR-003**: Lifetime and year-to-date net dividend totals MUST remain separately available in
  USD and MUST NOT double-count income in portfolio profit.
- **FR-004**: Reinvested dividend events MUST continue to increase real holding quantity using the
  recorded reinvested quantity; cash dividends MUST continue to follow existing ledger rules.
- **FR-005**: The owner MUST be able to list, add, remove, and reorder only their own benchmark
  definitions.
- **FR-006**: Benchmark symbols MUST be normalized and validated before creation; one owner MUST
  NOT have duplicate definitions for the same normalized symbol.
- **FR-007**: Invalid symbols, duplicate symbols, unavailable symbol data, and temporary provider
  failures MUST produce distinct actionable outcomes and MUST NOT create a definition.
- **FR-008**: A benchmark reorder MUST contain exactly the owner's current definition set and MUST
  either persist a dense complete order or make no ordering change.
- **FR-009**: A stale or conflicting reorder MUST reload the confirmed authoritative order rather
  than overwrite newer state.
- **FR-010**: Benchmark ordering MUST be operable by pointer, keyboard, and touch-friendly move
  controls; drag interaction MUST NOT be the sole mechanism.
- **FR-011**: The benchmark list MAY be empty, MUST remain empty across reloads, and MUST NOT cause
  automatic default creation or primary-benchmark selection.
- **FR-012**: Removing a benchmark definition MUST retain shared market observations, and re-adding
  the same symbol MUST be able to reuse retained applicable observations.
- **FR-013**: Successful benchmark mutations MUST make the benchmark list, primary comparison,
  comparison table, and performance chart converge on the same confirmed definitions and order.
- **FR-014**: Failed benchmark mutations MUST preserve or restore the last confirmed list and MUST
  provide retry when the failure is recoverable.
- **FR-015**: Each benchmark MUST apply the real portfolio's external USD capital flows at the same
  effective market timing.
- **FR-016**: Benchmarks MUST NOT receive real-portfolio trades, cash dividends, or reinvested
  dividends.
- **FR-017**: Each benchmark MUST include its own distributions and splits exactly once through
  adjusted total-return observations, with no synthetic reinvestment commission.
- **FR-018**: The dashboard MUST NOT display the former data-quality note section.
- **FR-019**: Missing required market data MUST be localized to the affected result with symbol or
  date context and retry, while a dashboard-wide failure remains a last resort.
- **FR-020**: User-facing transaction actions and statuses MUST use cancellation terminology and
  MUST explain that immutable audit history is retained while the cancelled event is excluded
  from calculations.
- **FR-021**: The migration MUST remove legacy exchange-rate persistence without transforming or
  deleting USD source events, benchmark definitions, or shared market observations.
- **FR-022**: Before and after migration, retained financial and ownership data MUST be reconciled
  with full ordered content fingerprints capable of detecting a changed row at unchanged row count.
- **FR-023**: Production database administration MUST remain restricted to the established
  loopback-only endpoint and secure tunnel boundary.
- **FR-024**: Deployment MUST have a verified pre-change backup and matching application rollback
  point before the legacy exchange-rate data is removed.

### Key Entities

- **Portfolio Event**: An immutable USD contribution, withdrawal, trade, commission, cash dividend,
  or reinvested dividend with ownership, time, financial, audit, and cancellation attributes.
- **Benchmark Definition**: An owner-scoped normalized symbol, retained display name, and dense
  position in the owner's optional comparison list.
- **Market Observation**: Shared dated price and adjusted total-return information with source and
  freshness attributes; it outlives removal of a benchmark definition.
- **Portfolio Analysis**: Derived USD totals, holdings, dividend metrics, benchmark comparisons,
  and performance series recomputable from source events and market observations.
- **Cancellation Record**: The attributable compensating history that marks an original event as
  excluded without physically deleting or editing it.
- **Reconciliation Fingerprint**: Stable ordered evidence that retained production rows and
  financial totals are unchanged across backup, restore, migration, and deployment.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Across desktop and mobile acceptance flows, 100% of accepted and displayed monetary
  values use USD and zero TRY or exchange-rate controls, values, requests, or quality-note sections
  are present.
- **SC-002**: An authenticated owner can add, remove, reorder by drag, reorder without drag, and
  clear benchmarks in no more than two interactions per action after opening the manager.
- **SC-003**: In automated concurrency testing, 100% of duplicate add races result in exactly one
  stored definition, and 100% of stale or foreign reorder attempts leave the confirmed order
  unchanged.
- **SC-004**: In deterministic financial fixtures, real cash and reinvested dividend events
  contribute zero cash flow to benchmarks, while benchmark distributions affect benchmark value
  exactly once.
- **SC-005**: After clearing all benchmarks and reloading at least twice, the list remains empty
  every time and no comparison is silently selected.
- **SC-006**: A one-row retained-data mutation with unchanged row count is detected in 100% of
  backup/restore negative checks.
- **SC-007**: Pre- and post-migration retained-row fingerprints, USD transaction totals, and
  lifetime and year-to-date dividend totals match exactly.
- **SC-008**: Six loaded-state production acceptance captures cover overview, holdings, and
  benchmark management at desktop and mobile widths, with no skeleton accepted as evidence.
- **SC-009**: Every expected missing-data or mutation failure tested gives localized context and a
  recovery action without displaying a fabricated numeric result.

## Assumptions

- The product has one authenticated owner role; all benchmark ownership comes from the active
  session.
- Existing source financial events are USD-denominated, as confirmed by the owner; importing or
  converting TRY source events is outside scope.
- The supported benchmark methodology remains pure adjusted total return; alternative
  methodologies and custom display-name editing are outside scope.
- Existing display names for migrated benchmark definitions remain unchanged; a new definition
  initially uses its normalized symbol as display name.
- Shared market observations may serve portfolio holdings and multiple benchmark definitions and
  therefore are not owned by a single definition.
- Existing immutable cancellation mechanics remain the source of truth; only user-facing language
  and recoverability are changed.
- Production migration occurs only after a fresh verified backup and may be rolled back with the
  matching application version and database dump.
