# Feature Specification: Correct Portfolio and Pure Benchmark

**Feature Branch**: `001-correct-portfolio-benchmark`

**Created**: 2026-08-26

**Status**: Approved

**Input**: Track USD contributions, portfolio transactions, dividends, historical TRY value, and
pure alternative investments without transferring real-portfolio dividends to benchmarks.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Trust the Real Portfolio Return (Priority: P1)

As the investor, I can see how much external USD capital I contributed, what it is worth now, and
how much I gained in both USD and TRY without entering any TRY contribution amount.

**Why this priority**: Every other comparison is misleading unless the real portfolio capital,
fees, cash, holdings, and currency effects are correct.

**Independent Test**: Load the approved golden portfolio, inspect its contribution, holdings,
cash, commission, USD return, historical TRY contribution, current TRY value, and TRY return, then
compare every figure with the manually verified expected result.

**Acceptance Scenarios**:

1. **Given** a USD BUY with price, quantity, and commission, **When** the portfolio is valued,
   **Then** external contribution equals price times quantity plus commission, invested asset cost
   excludes commission, and the commission remains visible as an expense.
2. **Given** several contributions on different dates, **When** TRY performance is viewed,
   **Then** each contribution is translated using its applicable historical USD/TRY observation
   and the current value is translated using the current observation.
3. **Given** a DRIP event, **When** the portfolio is valued, **Then** the received shares and
   dividend income increase while external contributed capital remains unchanged.
4. **Given** a sale that leaves proceeds in the account, **When** the portfolio is valued,
   **Then** holdings decrease and account cash increases without creating an external withdrawal.

---

### User Story 2 - Compare Pure Alternatives Fairly (Priority: P2)

As the investor, I can answer how much the same external USD contributions would be worth if they
had been invested in another instrument whose own distributions were reinvested.

**Why this priority**: The product's central decision-support value is a fair, explainable
counterfactual comparison.

**Independent Test**: Run the same dated contributions through one manually verified benchmark
series and confirm units, value, return, and difference from the real portfolio without using any
real-portfolio dividend event.

**Acceptance Scenarios**:

1. **Given** a normal contributed BUY with commission, **When** a pure benchmark is simulated,
   **Then** it receives the same total external capital, pays the same normal BUY commission, and
   invests only the remaining amount.
2. **Given** real DRIP and cash-dividend events, **When** a pure benchmark is simulated,
   **Then** neither event is copied and the benchmark earns only distributions represented by its
   own total-return observations.
3. **Given** a benchmark contribution on a non-trading day, **When** no same-day observation
   exists, **Then** the first subsequent trading observation is used and disclosed.
4. **Given** a real sale that is not an external withdrawal, **When** the benchmark is valued,
   **Then** its holdings do not change.
5. **Given** an external withdrawal, **When** the benchmark is valued, **Then** the same dated
   amount is removed without allowing a negative unit balance.

---

### User Story 3 - Understand Dividend Income (Priority: P3)

As the investor, I can see how much dividend income I received over my lifetime and this year,
including where it came from and whether it was reinvested or held as cash.

**Why this priority**: Dividend income is an explicit investment outcome and must be visible
without being double-counted as contributed capital or profit.

**Independent Test**: Load mixed DRIP and cash dividends across two calendar years and two symbols,
then verify lifetime, year-to-date, symbol, type, USD, and historical TRY breakdowns.

**Acceptance Scenarios**:

1. **Given** net DRIP and cash-dividend events, **When** the dividend summary is viewed,
   **Then** lifetime and year-to-date net income match the sum of the applicable events.
2. **Given** dividend events for several symbols, **When** the breakdown is viewed,
   **Then** symbol totals and DRIP-versus-cash totals reconcile to the lifetime total.
3. **Given** a dividend with gross amount and withholding, **When** totals are viewed,
   **Then** gross, withholding, and net received remain distinguishable and the headline uses net.
4. **Given** a DRIP that increased holdings, **When** total portfolio profit is calculated,
   **Then** the income is not added a second time on top of the resulting shares.

---

### User Story 4 - Inspect Return Meaning and Data Quality (Priority: P4)

As the investor, I can distinguish simple gain, money-weighted return, and time-weighted return and
can see when a price or FX observation is stale, substituted, or missing.

**Why this priority**: Advanced metrics are useful only when their meaning and data quality are
clear.

**Independent Test**: Use a portfolio with multiple contributions and one missing observation,
then verify the three return measures, their descriptions, the selected fallback date, and the
visible data-quality warning.

**Acceptance Scenarios**:

1. **Given** irregular external contributions, **When** return details are viewed, **Then** simple
   gain, XIRR, and TWR are labeled separately with concise definitions.
2. **Given** an unavailable required observation, **When** a result cannot be produced under the
   declared fallback rule, **Then** the affected result is unavailable and explains the missing
   date instead of silently estimating.
3. **Given** a stale current quote, **When** the dashboard is viewed, **Then** its observation time
   and stale status are visible.

### Edge Cases

- Multiple events for the same symbol and date are processed deterministically by event time and
  stable identifier.
- Fractional shares retain sufficient precision and do not drift across repeated calculations.
- A sale cannot consume more shares than the open lots; invalid events are rejected with the
  available quantity.
- A withdrawal cannot exceed available cash or benchmark value.
- A zero or negative price, quantity, commission, dividend, or FX rate is rejected where that value
  is not meaningful for the selected event.
- Cash dividends remain portfolio cash until a later trade or withdrawal explicitly uses them.
- A symbol change, split, or unavailable total-return series is surfaced as a data-quality issue.
- XIRR with no valid sign change or TWR with an invalid valuation boundary is shown as unavailable,
  with a reason.
- Leap days, year boundaries, daylight-saving changes, and the Europe/Istanbul display timezone do
  not change the market-date assigned to an event.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The system MUST record external USD deposits and withdrawals separately from trades,
  dividends, and commissions.
- **FR-002**: The system MUST allow a USD contribution and its associated BUY to be captured in one
  user flow while preserving them as distinguishable source events.
- **FR-003**: Existing BUY records MUST be interpretable as same-date USD contributions equal to
  price times quantity plus commission during historical migration.
- **FR-004**: The system MUST derive historical TRY contribution from dated USD contributions and
  dated USD/TRY observations; users MUST NOT be required to enter TRY contribution.
- **FR-005**: Current TRY value MUST use the current applicable USD/TRY observation and MUST NOT
  reuse historical contribution rates.
- **FR-006**: Portfolio holdings MUST be calculated from BUY, SELL, and DRIP quantities using
  deterministic lot accounting.
- **FR-007**: Commission MUST reduce economic return and MUST NOT be counted as an invested asset.
- **FR-008**: A sale MUST add net proceeds to portfolio cash and MUST NOT imply an external
  withdrawal.
- **FR-009**: A cash dividend MUST add net received value to portfolio cash and MUST NOT add
  external capital.
- **FR-010**: A DRIP MUST add shares and dividend income without adding external capital.
- **FR-011**: A pure benchmark MUST react only to external deposits and withdrawals.
- **FR-012**: Each pure benchmark MUST use its own split- and distribution-adjusted total-return
  observations and MUST NOT receive real-portfolio DRIP or cash-dividend events.
- **FR-013**: A benchmark MUST deduct the corresponding normal BUY commission before investing a
  linked contribution and MUST NOT apply a separate DRIP commission to embedded distributions.
- **FR-014**: When an event date lacks a benchmark observation, the system MUST use the first
  subsequent trading observation and disclose the effective date.
- **FR-015**: The system MUST NOT select an earlier or later observation merely because it is
  closest in absolute calendar distance.
- **FR-016**: The system MUST calculate real and benchmark current value, absolute gain, simple
  contribution return, XIRR, and TWR from the same valuation date.
- **FR-017**: The system MUST show the value and return difference between the real portfolio and
  every selected benchmark.
- **FR-018**: The system MUST report lifetime and year-to-date net dividends by symbol, event type,
  USD amount, and historical TRY equivalent.
- **FR-019**: The system MUST retain gross dividend, withholding, and net received values when they
  are supplied; legacy events MAY treat their recorded amount as net received.
- **FR-020**: Dividend income MUST be reported without being added twice to portfolio profit.
- **FR-021**: Every market and FX observation used in a calculation MUST expose source date,
  retrieval time, freshness, and whether a fallback date was used.
- **FR-022**: Missing or unusable required data MUST make the affected result visibly unavailable;
  the system MUST NOT substitute cost basis, a value of one, or an undisclosed stale observation.
- **FR-023**: Users MUST be able to trace a headline value to its source events and observation
  dates.
- **FR-024**: All persisted and calculated financial values MUST follow declared decimal precision
  and rounding rules.
- **FR-025**: Identical source events and observations MUST always produce identical results.

### Key Entities

- **Capital Flow**: An external USD deposit or withdrawal, with event date, amount, optional linked
  trade, and audit identity.
- **Trade**: A BUY or SELL of a symbol with market date, price, quantity, commission, and optional
  linked capital flow.
- **Dividend Event**: A DRIP or cash distribution with symbol, date, gross amount, withholding, net
  received, reinvested quantity, and reinvestment price where applicable.
- **Portfolio Cash**: The recomputed balance produced by capital flows, sale proceeds, cash
  dividends, and later cash uses.
- **Market Observation**: A dated raw or total-return value for a symbol, including source,
  retrieval time, and freshness.
- **FX Observation**: A dated USD/TRY rate with source, retrieval time, and freshness.
- **Benchmark Definition**: A selected comparison symbol, display name, order, and pure-alternative
  methodology version.
- **Valuation Result**: A derived, reproducible portfolio or benchmark snapshot for an as-of date.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Every golden-portfolio USD and TRY monetary output matches its manually verified
  result to the displayed cent, and share quantities match to six decimal places.
- **SC-002**: Removing every real DRIP and cash-dividend event leaves each pure benchmark result
  unchanged for identical external capital flows and market observations.
- **SC-003**: The migrated production dataset reconciles 100% of users, settings, source events,
  BUY contribution totals, commissions, dividend totals, and open quantities.
- **SC-004**: A user can trace any headline value to source events and observation dates in no more
  than three interactions.
- **SC-005**: A user can record a combined USD contribution and BUY in under 60 seconds without
  entering a TRY amount.
- **SC-006**: All unavailable or stale required observations produce a visible status; zero
  calculation paths silently substitute an undisclosed value.
- **SC-007**: Lifetime dividend totals reconcile exactly with symbol and DRIP-versus-cash
  breakdowns for every supported date filter.
- **SC-008**: Repeating a calculation with unchanged source data produces byte-for-byte equivalent
  rounded financial results.

## Assumptions

- Existing BUY records represent external USD contributed on the BUY date; their contribution is
  price times quantity plus commission.
- Existing DRIP records represent net dividend value reinvested with zero commission.
- Existing cash-dividend records represent net received cash when gross and withholding are
  unavailable.
- A real SELL is an internal portfolio event unless an explicit withdrawal also exists.
- Benchmarks are selected instruments for which a usable adjusted total-return history exists.
- Current production data contains no historical withdrawals; support is nevertheless required for
  correct future accounting.
- The product is a personal tracking and comparison tool, not tax accounting or investment advice.
