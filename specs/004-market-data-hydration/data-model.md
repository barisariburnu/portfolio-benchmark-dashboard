# Data Model: Auditable Market Data Hydration

## MarketObservation

Existing retained daily observation for one market instrument.

| Field | Type | Rules |
|-------|------|-------|
| `id` | Stable string | Primary identity generated on first insert |
| `symbol` | Normalized string | Trimmed uppercase; non-empty; provider result must match the requested instrument semantics |
| `marketDate` | Calendar date | Valid `YYYY-MM-DD`; at or between the requested hydration bounds |
| `source` | String | Non-empty stable provider identity; `yahoo-finance` for this adapter |
| `closeUSD` | Optional decimal price | Positive when present; required for real-holding observations |
| `adjustedCloseUSD` | Optional decimal price | Positive when present; required for benchmark observations |
| `freshness` | `FRESH` or `STALE` | Provider rows enter as `FRESH`; selection rules may still report stale/fallback use by effective date |
| `fetchedAt` | Instant | One timestamp shared by a validated provider response |

Unique identity is `(symbol, marketDate, source)`. A refresh updates prices, freshness, and
`fetchedAt` for that identity so later distributions can revise historical adjusted values.

## FxObservation

Existing retained daily USD/TRY observation.

| Field | Type | Rules |
|-------|------|-------|
| `id` | Stable string | Primary identity generated on first insert |
| `pair` | `USDTRY` | Only pair supported by this feature |
| `marketDate` | Calendar date | Valid `YYYY-MM-DD`; within requested bounds |
| `source` | String | Non-empty stable provider identity |
| `rate` | Decimal FX rate | Positive; TRY units for one USD |
| `freshness` | `FRESH` or `STALE` | Same interpretation as market observations |
| `fetchedAt` | Instant | Retrieval time for the validated response |

Unique identity is `(pair, marketDate, source)` and refresh uses conflict update.

## BenchmarkDefinition

Existing first-class user-owned pure alternative definition.

| Field | Type | Rules |
|-------|------|-------|
| `id` | Stable string | Deterministic legacy identity or generated identity |
| `userId` | User identity | Required owner; foreign-key constrained |
| `symbol` | Normalized string | Trimmed uppercase and distinct per user |
| `displayName` | String | Saved legacy name when available, otherwise symbol |
| `sortOrder` | Integer | Zero-based position in the normalized legacy list |
| `methodologyVersion` | `pure-adjusted-close` | Only supported methodology |
| `createdAt` / `updatedAt` | Instant | Legacy setting time where available, otherwise migration time |

Unique identity is `(userId, symbol)`. Restoration updates the definition only when the same
legacy identity is encountered; it never creates a duplicate.

## Legacy Benchmark Projection

Pure derived migration value; not a new persisted table.

| Field | Source and normalization |
|-------|--------------------------|
| `userId` | Owning legacy setting user |
| `symbols` | `benchmark_symbols` comma-separated order; fallback `benchmark_symbol`; trim, uppercase, remove blanks and later duplicates |
| `displayName` | `benchmark_name_<SYMBOL>`; fallback `benchmark_name` for the matching single symbol; otherwise normalized symbol |
| `sortOrder` | Position after blank and duplicate removal |
| `methodologyVersion` | Always `pure-adjusted-close` |

## Observation Refresh State

Derived from retained rows; no competing refresh-state table is added.

| Value | Derivation |
|-------|------------|
| `rowCount` | Count for normalized instrument/pair and source in requested range |
| `firstMarketDate` | Minimum retained source date in range |
| `lastMarketDate` | Maximum retained source date in range |
| `lastFetchedAt` | Maximum retrieval instant in range |
| `needsRefresh` | True when no usable coverage exists or current-date coverage has not been fetched on the current UTC day |

## ObservationRefreshResult

Ephemeral service result returned to the route/orchestrator.

| Field | Type | Meaning |
|-------|------|---------|
| `refreshedSymbols` | String array | Instruments successfully retrieved and persisted |
| `skippedSymbols` | String array | Instruments whose retained coverage is current enough |
| `fxStatus` | `refreshed`, `skipped`, or `failed` | USD/TRY refresh outcome |
| `failures` | Array | Requested instrument/pair plus a sanitized failure category; no secret or response payload |

Provider failure never changes existing rows. Successful writes transition requested coverage from
missing/outdated to current for the day. There is no transition that deletes source events or
observations.

## UnavailableObservationError

Ephemeral typed error for a calculation whose permitted observation selection failed.

| Field | Type | Rules |
|-------|------|-------|
| `issues` | Non-empty `QualityIssue[]` | Includes `MISSING_PRICE` or `MISSING_FX`, requested date, and `symbol` or `pair: USDTRY` context |
| `message` | Sanitized string | Suitable for server logs; public route uses localized contract text |

This error does not carry provider internals and cannot contain a fallback numeric value.

## Relationships and Ownership

- A user owns source events and benchmark definitions.
- Market and FX observations are shared reference data, never user source events.
- An authenticated request may derive the required shared symbols from only that user's events and
  definitions; the returned portfolio remains filtered by user ownership.
- Calculations consume immutable source events plus retained observations. Refresh metadata is not
  a capital flow, trade, dividend, or calculation result.
