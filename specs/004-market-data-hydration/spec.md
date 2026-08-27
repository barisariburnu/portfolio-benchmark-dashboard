# Feature Specification: Auditable Market Data Hydration

**Feature Branch**: `codex/004-market-data-hydration`

**Created**: 2026-08-27

**Status**: Approved

**Input**: User description: "Fix the production dashboard error caused by unavailable market or FX data. Automatically load the required price, adjusted-price, and USD/TRY observations, preserve deterministic calculations, and restore the user's existing benchmark selections."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Open an Accurate Portfolio Dashboard (Priority: P1)

As the investor, I can open the dashboard and see my current portfolio value without manually entering prices or TRY amounts because the required market and USD/TRY observations are loaded before valuation.

**Why this priority**: The production dashboard currently cannot calculate the portfolio at all, so every other dashboard capability depends on this journey.

**Independent Test**: Start with source events but no stored market observations, open the dashboard, and verify that the real holdings, USD value, TRY value, contributions, gains, and dividend summary become available from dated source observations.

**Acceptance Scenarios**:

1. **Given** open positions and no stored price observations, **When** the user opens the dashboard, **Then** the system obtains and retains the required dated observations and calculates the portfolio.
2. **Given** historical USD contributions, **When** the portfolio is calculated, **Then** historical TRY statistics use dated USD/TRY observations while the current TRY value uses the current applicable observation.
3. **Given** the same source events and unchanged observations, **When** the calculation is repeated, **Then** every rounded financial result is identical.

---

### User Story 2 - Compare the Restored Alternatives (Priority: P2)

As the investor, I can see the alternative investments I previously selected, in their original order and with their saved display names, and compare them using each alternative's own total-return history.

**Why this priority**: Benchmark comparison is a central purpose of the product, but the migrated production data currently contains no active benchmark definitions.

**Independent Test**: Migrate a user whose legacy settings contain an ordered benchmark list and saved names, then verify that every distinct benchmark appears in the same order and is valued from adjusted observations without receiving real-portfolio dividends.

**Acceptance Scenarios**:

1. **Given** an ordered legacy benchmark list, **When** migration completes, **Then** every distinct valid symbol is restored once in the original order.
2. **Given** a saved display name for a benchmark, **When** it is restored, **Then** the saved name is shown; otherwise the normalized symbol is used.
3. **Given** a restored benchmark and real-portfolio DRIP or cash-dividend events, **When** the benchmark is calculated, **Then** those real events are not copied and the benchmark receives distributions only through its own adjusted total-return observations.

---

### User Story 3 - Understand Unavailable or Stale Results (Priority: P3)

As the investor, I can distinguish a valid calculation from a stale or unavailable result, so an upstream data failure never looks like a trustworthy financial value.

**Why this priority**: A financial dashboard must remain honest when external observations cannot be obtained.

**Independent Test**: Make the observation source unavailable with and without previously retained usable observations, then verify that usable retained observations remain traceable and insufficient data produces an explicit unavailable result without invented values.

**Acceptance Scenarios**:

1. **Given** a temporary source failure and previously retained observations that satisfy the declared date rule, **When** the dashboard is opened, **Then** the calculation uses only those retained observations and exposes their dates and freshness.
2. **Given** a required observation that cannot be obtained and no retained observation permitted by the declared date rule, **When** valuation is requested, **Then** the affected result is unavailable and identifies the missing symbol, pair, and requested date.
3. **Given** a non-trading day, **When** current valuation is requested, **Then** the most recent permitted trading observation is used and its effective date is disclosed.

### Edge Cases

- Multiple holdings or benchmarks refer to the same normalized symbol.
- A symbol contains exchange or instrument suffix characters such as `=`, `-`, or `.`.
- The requested date is a weekend, exchange holiday, or a trading day before market close.
- A source response contains a missing close, missing adjusted close, invalid date, non-positive value, duplicate day, or unexpected currency.
- A benchmark existed only in the single legacy benchmark setting rather than the ordered list setting.
- The ordered legacy list contains blanks, duplicates, mixed casing, or a symbol without a saved display name.
- Two dashboard requests attempt to refresh the same symbol at the same time.
- Historical adjusted values change after a distribution and must replace older retained observations for the same source date.
- The observation source is rate-limited or unavailable after older observations have already been retained.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The system MUST determine the complete distinct set of required symbols from open and historical real-portfolio events plus active benchmark definitions.
- **FR-002**: Before a valuation that lacks sufficient retained coverage, the system MUST obtain dated market observations from the earliest relevant source event through the requested valuation date.
- **FR-003**: Real-portfolio valuation MUST use unadjusted closing observations, while pure benchmark valuation MUST use split- and distribution-adjusted closing observations from that benchmark's own history.
- **FR-004**: The system MUST obtain and retain dated USD/TRY observations covering historical contribution, dividend, performance-series, and current valuation requirements.
- **FR-005**: Every retained observation MUST include its instrument or pair, source date, source identity, retrieval time, freshness state, and applicable raw, adjusted, or FX value.
- **FR-006**: The system MUST refresh observation coverage when it is absent, incomplete, or not refreshed for the requested valuation day, while avoiding repeated upstream retrieval during unchanged same-day use.
- **FR-007**: Refreshing a date and source that already exists MUST update that observation rather than create a duplicate.
- **FR-008**: Concurrent refresh requests MUST leave one valid observation per instrument, source date, and source identity.
- **FR-009**: The system MUST validate observation dates, positive values, supported currency semantics, and required raw or adjusted fields before those observations can affect a calculation.
- **FR-010**: A failed refresh MUST NOT delete or overwrite previously retained valid observations.
- **FR-011**: When retained observations satisfy the declared selection rule, the system MUST be able to calculate without a successful live refresh and MUST expose the effective dates and freshness of the observations used.
- **FR-012**: When a required observation remains unavailable, the system MUST mark the affected calculation unavailable and MUST NOT substitute cost basis, a value of one, a manually invented rate, or an undisclosed stale value.
- **FR-013**: Legacy ordered benchmark settings MUST be converted into active benchmark definitions during migration, preserving order, normalized distinct symbols, saved display names, and the pure adjusted-total-return methodology.
- **FR-014**: If the ordered legacy benchmark list is absent, the system MUST restore the single legacy benchmark symbol when present.
- **FR-015**: Re-running legacy migration or benchmark restoration MUST be idempotent and MUST NOT duplicate definitions or observations.
- **FR-016**: Migration reconciliation MUST include benchmark-definition identities, ownership, order, names, methodology, and counts in addition to existing source-event and FX checks.
- **FR-017**: The dashboard MUST continue to accept capital additions in USD and derive TRY statistics automatically; this feature MUST NOT introduce a TRY contribution input.
- **FR-018**: Each benchmark MUST remain a pure alternative driven only by external capital flows and its own adjusted total-return observations; real DRIP and cash dividends MUST NOT be transferred to it.
- **FR-019**: Observation refresh and benchmark restoration MUST preserve user ownership and MUST NOT expose one user's financial configuration to another user.
- **FR-020**: Historical calculations MUST remain reproducible from retained source events and observations without requiring the upstream source to return the same response again.
- **FR-021**: Existing authenticated price and USD/TRY lookup flows MUST use the same validated observation source and MUST NOT return a hard-coded or otherwise invented fallback value when observations are unavailable.

### Key Entities

- **Market Observation**: A dated instrument value containing optional raw close, optional adjusted close, source identity, retrieval time, and freshness state.
- **FX Observation**: A dated USD/TRY rate containing source identity, retrieval time, and freshness state.
- **Benchmark Definition**: A user's normalized alternative symbol, display name, order, and pure total-return methodology.
- **Observation Refresh**: An idempotent attempt to make the required market and FX date coverage sufficient without becoming a financial source of truth itself.
- **Data Quality Issue**: A traceable stale, fallback-date, invalid, or missing-data condition associated with a symbol or currency pair and requested date.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Starting from the migrated production dataset with no retained market observations, the first dashboard load produces a calculated real portfolio and dividend summary for all open holdings within 15 seconds under normal source availability.
- **SC-002**: A subsequent same-day dashboard load with unchanged source events and observations completes within 2 seconds and does not require another upstream retrieval.
- **SC-003**: All 11 configured production benchmarks are restored once, in their saved order, with their saved display names and pure adjusted-total-return methodology.
- **SC-004**: The open BALI and SPYI positions and every restored benchmark have traceable dated observations covering their required calculation period.
- **SC-005**: One hundred percent of retained observations used in a calculation expose source date, source identity, retrieval time, and freshness state.
- **SC-006**: Repeating a calculation with unchanged source events and retained observations produces byte-for-byte equivalent rounded financial outputs.
- **SC-007**: Provider failure tests produce zero invented price or FX values and preserve one hundred percent of previously retained valid observations.
- **SC-008**: Migration reconciliation reports exact agreement for benchmark identities, ownership, order, display names, methodology, and counts, and a second migration run creates zero duplicate benchmark definitions.
- **SC-009**: Desktop and mobile dashboard acceptance checks no longer show the generic market-or-FX loading error when permitted observations are available.
- **SC-010**: Automated failure scenarios for every authenticated price and USD/TRY lookup path return no invented numeric value and identify unavailable data explicitly.

## Assumptions

- The existing authenticated dashboard, immutable source events, portfolio formulas, and pure benchmark methodology remain the governing calculation behavior.
- Daily closing observations are sufficient; intraday trading analytics are outside this feature's scope.
- A valuation may use a recent permitted trading-day observation before the current market has closed, provided the effective date and freshness remain visible.
- The current production benchmark settings are the authoritative migration source for the initial active benchmark list.
- Upstream observations are an external dependency and may be temporarily unavailable or rate-limited; retained validated observations are the continuity mechanism.
- Editing the active benchmark list through a new settings interface is outside this feature; this feature restores and calculates the existing selections.
