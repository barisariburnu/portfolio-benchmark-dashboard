# Research: USD-Only Benchmark Management

**Date**: 2026-08-27

## Decision 1: Remove FX as a complete vertical slice

**Decision**: Remove FX domain types, repositories, refresh operations, provider calls, API fields,
routes, query state, controls, copy, fixtures, and persistence. Retain structured USD market-price
failures and localize them to affected dashboard regions.

**Rationale**: Hiding TRY in the UI while retaining it in contracts and orchestration would keep
an unnecessary failure dependency and allow future accidental use. Production source events are
already USD-only, so there is no conversion migration to preserve.

**Alternatives considered**:

- Keep FX internally but hide it: rejected because calculations could still fail on irrelevant
  exchange-rate data and the product contract would remain ambiguous.
- Keep the FX table as an unused cache: rejected because it conflicts with the USD-only
  persistence rule and creates dead operational surface.

## Decision 2: Keep pure adjusted-close benchmark semantics

**Decision**: Apply only external USD capital flows to each alternative at matching effective
market timing. Use adjusted close for valuation so the benchmark's own distributions and splits
are represented exactly once. Never copy real trades, cash dividends, or DRIP events, and never
add synthetic reinvestment commissions.

**Rationale**: Copying real dividend events would give an alternative cash flows it did not earn.
Raw close without separate benchmark distribution data would omit total return. Adjusted close is
the existing deterministic methodology and answers the owner's counterfactual question fairly.

**Alternatives considered**:

- Copy real dividends/DRIP to all benchmarks: rejected as financially misleading.
- Fetch and simulate every benchmark distribution event: rejected as a larger methodology change
  with new provider and reconciliation complexity.
- Price-return-only benchmarks: rejected because distributions would be omitted.

## Decision 3: Put mutation invariants in owner-scoped commands

**Decision**: A focused service normalizes symbols, validates coverage, derives ownership from the
authenticated session, translates uniqueness conflicts, deletes only owned definitions, and
applies exact-set dense ordering atomically. Route handlers only authenticate, validate request
shape, invoke commands, and map known errors.

**Rationale**: One policy boundary makes ownership and concurrency testable independently of HTTP
and prevents duplicate rules across routes and UI.

**Alternatives considered**:

- Direct database writes in route handlers: rejected because transaction, ownership, and error
  rules would be duplicated.
- Client-supplied owner IDs: rejected because they expand the authorization attack surface.
- Pairwise move endpoints: rejected because concurrent moves are harder to validate atomically
  than a complete ordered set.

## Decision 4: Treat the complete ordered ID set as the concurrency token

**Decision**: Reorder accepts the full current list of unique definition IDs. Inside one
transaction the service compares exact owner-scoped set equality, rejects missing, extra, stale,
duplicate, or foreign IDs, and writes dense zero-based positions.

**Rationale**: The owner list is small, so complete-set validation is simple and makes stale
updates detectable without a second version field.

**Alternatives considered**:

- Last-write-wins order: rejected because stale clients could silently erase newer changes.
- Add a list-version column: rejected as unnecessary schema complexity for this personal-scale
  collection.

## Decision 5: Coordinate one browser cache boundary

**Decision**: One benchmark hook owns the ordered definitions query and add/remove/reorder
mutations. It snapshots confirmed state, supports optimistic ordering, restores on failure, reloads
on conflicts, and invalidates benchmark definitions, portfolio analysis, and performance series
after successful changes.

**Rationale**: The list, primary comparison, table, and chart are multiple views of one ordered
definition set and must converge together.

**Alternatives considered**:

- Independent component-local lists: rejected because views can disagree after mutation.
- Full page reload after each action: rejected because it loses context and obscures precise
  failure recovery.

## Decision 6: Provide drag plus explicit move controls

**Decision**: Use drag-and-drop for efficient pointer/touch ordering, while always exposing named
move-up and move-down controls that work by keyboard and touch. The manager is a dialog on wide
screens and a full-width sheet/dialog on narrow screens.

**Rationale**: Drag alone is not reliably operable by keyboard or all assistive technologies.
Explicit moves create a deterministic accessible fallback and a clear automated test surface.

**Alternatives considered**:

- Drag only: rejected for accessibility.
- Numeric position fields: rejected as slower and more error-prone for a short ordered list.
- Separate benchmark settings page: rejected because this is a small dashboard-context task.

## Decision 7: Preserve immutable cancellation internals and change only product language

**Decision**: Keep reversal command and schema names internally. User-facing actions become
`Iptal Et`, statuses become `Iptal Edildi`, the reason becomes `Iptal nedeni`, and confirmation
states that the original remains in audit history but is excluded from calculations.

**Rationale**: The existing compensating-event mechanism is correct. The problem is unclear
product terminology, not ledger architecture.

**Alternatives considered**:

- Physically delete transactions: rejected because it destroys audit history.
- Rename database columns and internal commands: rejected as unnecessary migration risk with no
  user value.

## Decision 8: Use full retained-row fingerprints for reversible FX removal

**Decision**: Before migration create a checksummed custom-format backup, restore it into an empty
temporary database, and compare stable ordered full-row digests for retained owner and financial
tables. A negative test mutates one retained row without changing row count and must fail. Drop
only `FxObservation`, then compare fingerprints and USD/dividend totals again.

**Rationale**: Row counts and aggregate totals can miss offsetting or same-count corruption. Full
fingerprints make the destructive boundary explicit and independently testable.

**Alternatives considered**:

- Row counts only: rejected because changed content can pass.
- Aggregate financial totals only: rejected because ownership, audit, idempotency, or cancellation
  fields could change without affecting totals.
- Keep a public database port for easier administration: rejected; the established loopback plus
  SSH tunnel boundary remains sufficient.

## Clarification Status

All technical and product choices are resolved by the approved design and constitution v2.0.0.
No `NEEDS CLARIFICATION` item remains.
