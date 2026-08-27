# Data Model: USD-Only Benchmark Management

**Date**: 2026-08-27

## Overview

The durable model keeps immutable USD source events, owner-scoped benchmark definitions, and
shared USD market observations. Portfolio analyses, charts, dividend summaries, and cancellation
statuses remain derived read models. Legacy FX observations are removed.

## Durable Entities

### User

Represents an authenticated portfolio owner.

| Field | Rules |
|---|---|
| id | Stable unique identifier; derived from the active session for every mutation |
| username | Unique login identity |
| displayName | Optional presentation value |
| sessionVersion | Invalidates prior sessions when security state changes |
| createdAt / updatedAt | Auditable timestamps |

**Relationships**: Owns capital flows, trades, dividend events, settings, and benchmark
definitions. Does not own shared market observations.

### CapitalFlow

An immutable external USD contribution or withdrawal.

| Field | Rules |
|---|---|
| id / userId | Stable identity and owner |
| kind | `DEPOSIT` or `WITHDRAWAL` |
| marketDate | USD ledger effective date |
| amountUSD | Positive decimal amount; sole monetary field |
| sequence | Deterministic same-day ordering |
| idempotencyKey | Optional owner-scoped replay protection |
| notes | Optional owner note |
| reversedAt / reversalReason | Optional compensating cancellation metadata |
| createdAt / updatedAt | Audit timestamps |

**Invariants**:

- The source amount is never rewritten during this feature.
- A cancelled flow remains stored but is excluded from active calculations.
- A normal linked BUY contribution equals price times quantity plus commission.

### Trade

An immutable USD purchase or sale.

| Field | Rules |
|---|---|
| id / userId | Stable identity and owner |
| kind | `BUY` or `SELL` |
| symbol | Normalized instrument symbol |
| marketDate | Trade date |
| priceUSD | Positive decimal unit price |
| quantity | Positive decimal quantity |
| commissionUSD | Non-negative decimal expense |
| capitalFlowId | Optional unique link to an external capital flow |
| sequence / idempotencyKey | Deterministic order and optional replay protection |
| notes | Optional owner note |
| reversedAt / reversalReason | Optional cancellation metadata |
| createdAt / updatedAt | Audit timestamps |

**Invariants**:

- Commission is an expense, never an invested asset.
- Linked BUY behavior remains unchanged.
- A cancelled trade remains stored and is excluded from active holdings/calculations.

### DividendEvent

An immutable real-portfolio dividend in USD.

| Field | Rules |
|---|---|
| id / userId | Stable identity and owner |
| kind | `CASH` or `DRIP` |
| symbol / marketDate | Paying holding and effective date |
| grossUSD | Optional known gross decimal |
| withholdingUSD | Optional known withholding decimal |
| netUSD | Required net decimal |
| reinvestmentPriceUSD | Required for DRIP according to existing validation |
| reinvestedQuantity | Required for DRIP according to existing validation |
| sequence / idempotencyKey | Deterministic order and optional replay protection |
| notes | Optional owner note |
| reversedAt / reversalReason | Optional cancellation metadata |
| createdAt / updatedAt | Audit timestamps |

**Invariants**:

- DRIP increases real holding quantity by the recorded quantity.
- Cash follows existing ledger cash rules.
- Lifetime/YTD net dividend metrics count active events exactly once.
- No dividend event is copied into a benchmark.

### BenchmarkDefinition

An optional owner-scoped alternative and its position.

| Field | Rules |
|---|---|
| id / userId | Stable identity and owner |
| symbol | Trimmed uppercase, 1-20 characters, supported symbol format |
| displayName | Existing value retained; new definitions initially use symbol |
| sortOrder | Dense zero-based owner-local order |
| methodologyVersion | Fixed to `pure-adjusted-close` |
| createdAt / updatedAt | Audit timestamps |

**Uniqueness and ownership**:

- `(userId, symbol)` is unique.
- Every read/write is owner-scoped from the authenticated session.
- The owner may have zero definitions.
- Removing a definition never cascades to a market observation.

**State transitions**:

```text
absent --valid add--> active at final position
absent --invalid/duplicate/provider failure--> absent
active --exact-set reorder--> active at new dense position
active --stale/foreign reorder--> active at prior confirmed position
active --remove--> absent (shared observations retained)
absent after remove --valid re-add--> active (retained observations reusable)
```

### MarketObservation

Shared dated USD price and adjusted total-return information.

| Field | Rules |
|---|---|
| id | Stable unique identifier |
| symbol / marketDate / source | Unique observation key |
| closeUSD | Optional raw close decimal |
| adjustedCloseUSD | Optional adjusted total-return decimal |
| freshness | `FRESH` or `STALE` |
| fetchedAt | Provider fetch timestamp |

**Invariants**:

- Rows are shared cache data and have no benchmark-definition foreign key.
- Deleting a definition does not delete observations.
- Benchmark valuation uses adjusted close.
- Missing required values produce an unavailable result, not a fabricated number.

## Removed Entity

### FxObservation

`FxObservation` and its pair, rate, freshness, and fetch fields are dropped through one versioned
migration. No retained USD entity references it. The expected pre-migration row count is recorded
as intentionally removed evidence; it is not included in post-migration retained fingerprints.

## Derived Read Models

### PortfolioAnalysis

Contains USD-only totals, positions, contributions, gains, return metrics, dividend metrics,
ordered benchmark comparisons, and localized market-data issues. It is recomputable from active
source events, ordered definitions, and market observations and is not persisted as a competing
source of truth.

### DividendSummary

Contains lifetime and year-to-date net USD totals plus USD breakdowns by symbol, event kind, month,
and event. No TRY equivalent exists.

### PerformanceSeries

Contains USD real-portfolio and ordered benchmark values or explicit unavailable states. A
benchmark receives external capital flows only; adjusted close includes its own distributions and
splits exactly once.

### Cancellation View

Maps existing reversal metadata to clear owner-facing status:

```text
active --cancel request succeeds--> cancelled
active --cancel request fails--> active with retry
cancelled --repeat request--> unchanged conflict/ineligible response
```

The original entity remains durable in every state.

### ReconciliationFingerprint

Stable ordered full-row digests for retained tables, including identity, ownership, financial,
audit, cancellation, and idempotency fields. At minimum it covers User, CapitalFlow, Trade,
DividendEvent, BenchmarkDefinition, and MarketObservation, plus USD/dividend functional totals.

**Validation rule**: Any retained-row content change must change the applicable digest even when
row count and aggregate financial totals are unchanged.

## Relationships

```text
User
|-- CapitalFlow -- optional one-to-one --> Trade
|-- Trade
|-- DividendEvent
`-- BenchmarkDefinition

BenchmarkDefinition -- symbol lookup only --> MarketObservation
PortfolioAnalysis  -- derived from -------> active USD events + definitions + observations
```

## Migration Invariants

1. Only the FX observation table is intentionally removed.
2. Retained row counts and full fingerprints match before and after migration.
3. USD contribution, commission, trade, and dividend totals match exactly.
4. Benchmark IDs, ownership, symbols, display names, methodology, and order match exactly.
5. Market observation rows remain unchanged.
6. Database host binding remains `127.0.0.1:55437`.
