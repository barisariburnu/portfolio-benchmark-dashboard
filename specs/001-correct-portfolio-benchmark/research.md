# Research: Correct Portfolio and Pure Benchmark

## Decision 1: Decimal arithmetic at domain boundaries

**Decision**: Use explicit `decimal.js` values for money, prices, quantities, and FX inside the
domain. Convert to JSON strings in service contracts and format only in the UI.

**Rationale**: PostgreSQL/Prisma Decimal maps to exact numeric values, while the current Float path
creates avoidable rounding risk. Explicit string serialization also prevents accidental JSON
binary-float changes.

**Alternatives considered**: Native number with final rounding (rejected for persisted financial
math); integer cents only (rejected because prices, FX, and fractional shares need more scale).

**Primary source**: https://www.prisma.io/docs/orm/reference/prisma-schema-reference#decimal

## Decision 2: Raw close for holdings, adjusted close for pure benchmarks

**Decision**: Value actual held quantities with raw close. Simulate each pure alternative with
adjusted-close ratios so that its own splits and distributions are reinvested. Do not copy actual
DRIP or cash dividends into benchmarks.

**Rationale**: Actual holdings already include recorded DRIP shares. Using adjusted close for those
shares would double count distributions; adjusted close is appropriate for the benchmark's
counterfactual total return.

**Alternatives considered**: Copy real dividends (rejected as instrument-dependent); fetch every
benchmark distribution and create synthetic DRIP events (rejected for unnecessary provider
complexity when adjusted history is available).

## Decision 3: External cash flow is the benchmark driver

**Decision**: Only DEPOSIT and WITHDRAWAL events change benchmark capital. A linked normal BUY
commission is deducted before buying benchmark units. SELL and actual dividends do not change a
benchmark unless an explicit withdrawal exists.

**Rationale**: Trading decisions inside the real portfolio are not external investor cash flows.

**Alternatives considered**: Mirror every trade (not a pure alternative); treat sale as withdrawal
(incorrect when proceeds remain in the account).

## Decision 4: Deterministic effective-date selection

**Decision**: Exact observation date first; otherwise first subsequent trading observation for an
investment event. Valuation dates use the latest observation on or before the as-of date. Every
fallback returns its effective date and quality state.

**Rationale**: The current absolute-nearest lookup can use future data for historical valuations or
earlier data for a weekend contribution without disclosing either.

**Alternatives considered**: Absolute nearest (rejected); always previous close (rejected for cash
that could not have been invested before contribution).

## Decision 5: XIRR and TWR are separate metrics

**Decision**: Implement XIRR with a bracketed Newton/bisection solver and TWR with subperiod returns
split at external cash flows. Return an unavailable reason when mathematical preconditions fail.

**Rationale**: XIRR reflects the investor's cash timing; TWR isolates investment performance.
Simple contribution return remains as the accessible headline.

**Alternatives considered**: One return percentage for every purpose (misleading); third-party
finance package (rejected because the small formulas need explicit testable behavior).

## Decision 6: Deterministic tests and provider adapters

**Decision**: Vitest fixtures supply all market and FX observations. The Yahoo adapter is tested
only as a mapping contract; live calls are excluded from regression suites.

**Rationale**: Provider revisions, network failures, and current prices must not change expected
financial results.

**Alternatives considered**: Live-data tests (flaky); snapshot-only tests (insufficient formula
coverage).
