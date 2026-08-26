# Feature Specification: Focused Portfolio Dashboard

**Feature Branch**: `003-focused-portfolio-dashboard`

**Created**: 2026-08-26

**Status**: Approved

**Input**: Deliver the selected A — Focused Overview with four primary metrics, a dedicated
dividend experience, transparent pure benchmarks, USD/TRY views, responsive navigation, visible
data quality, and streamlined USD transaction entry.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Understand the Portfolio at a Glance (Priority: P1)

As the investor, I can open the dashboard and immediately understand current value, net
contribution, total dividends, and the primary pure benchmark.

**Why this priority**: These four numbers answer the daily questions without forcing the user to
interpret dense tables.

**Independent Test**: Open the dashboard on desktop and mobile with realistic data and confirm the
four cards, value chart, currency switch, primary comparison, and visible last-update state.

**Acceptance Scenarios**:

1. **Given** a valued portfolio, **When** the overview opens, **Then** current value and gain, net
   USD contribution and TRY return, lifetime and year-to-date dividends, and primary benchmark
   value and difference appear above the fold.
2. **Given** the currency is switched, **When** TRY is selected, **Then** values use approved
   historical/current FX logic and labels do not imply a current-rate conversion of invested cost.
3. **Given** a stale or partial observation, **When** the overview opens, **Then** affected values
   show freshness or unavailable status.

---

### User Story 2 - Explore Portfolio and Benchmark Performance (Priority: P2)

As the investor, I can compare portfolio value or return with selected pure alternatives and
understand the method behind each result.

**Why this priority**: The chart and benchmark details turn the headline comparison into useful
decision evidence.

**Independent Test**: Change value/return, USD/TRY, date range, and benchmark selection; inspect a
contribution marker and verify every displayed series and method label.

**Acceptance Scenarios**:

1. **Given** selected benchmarks, **When** the user changes chart mode, currency, or date range,
   **Then** all visible series and axes update consistently.
2. **Given** a contribution or dividend date, **When** the user inspects its chart marker,
   **Then** event type, amount, effective market date, price, FX date, and relevant quality status
   are visible.
3. **Given** benchmark details, **When** the user opens them, **Then** invested capital, current
   value, simple return, XIRR, TWR, difference, and the pure-alternative method are explained.

---

### User Story 3 - Review Dividend Income (Priority: P3)

As the investor, I can review lifetime and year-to-date dividend income and understand its timing,
source, type, withholding, and historical TRY value.

**Why this priority**: The user explicitly wants total received dividends as a first-class metric.

**Independent Test**: Open the dividend view with mixed events, filter by period and symbol, and
reconcile headline, monthly, symbol, DRIP/cash, gross, withholding, net, USD, and TRY values.

**Acceptance Scenarios**:

1. **Given** dividend events, **When** the dividend tab opens, **Then** lifetime and year-to-date
   net totals, monthly distribution, and symbol shares are visible.
2. **Given** mixed DRIP and cash events, **When** filters change, **Then** every subtotal reconciles
   to the filtered net total.
3. **Given** legacy income without withholding detail, **When** it is displayed, **Then** the
   recorded amount is labeled net and missing gross information is not invented.

---

### User Story 4 - Record and Correct Activity Efficiently (Priority: P4)

As the investor, I can add a USD contribution with a BUY, record dividends, sales, or withdrawals,
and review or correct the resulting events from either desktop or mobile.

**Why this priority**: Reliable ongoing tracking requires low-friction, explicit event entry.

**Independent Test**: Complete each supported event flow on desktop and a narrow mobile viewport,
verify validation and success states, then edit or reverse an event and inspect the audit outcome.

**Acceptance Scenarios**:

1. **Given** a new investment, **When** USD contribution and BUY details are submitted together,
   **Then** both linked source events are saved without requesting TRY.
2. **Given** a DRIP or cash dividend, **When** it is saved, **Then** required fields match the
   selected type and the dividend summary updates.
3. **Given** invalid quantity, price, commission, or available shares, **When** submission occurs,
   **Then** the form preserves input and shows a specific corrective message.
4. **Given** a narrow viewport, **When** primary navigation, charts, cards, dialogs, or event lists
   are used, **Then** the flow completes without horizontal page overflow.

### Edge Cases

- Empty portfolios receive a clear first-action state rather than four misleading zero cards.
- Very long symbols, names, currencies, and negative values do not overlap or truncate meaning.
- A metric unavailable because of data quality is not rendered as zero.
- Chart series with different first valid dates remain distinguishable and disclose their coverage.
- Loading, empty, stale, partial, error, and success states have distinct text as well as color.
- Keyboard-only and screen-reader users can operate navigation, filters, dialogs, and forms.
- Reduced-motion preferences remove nonessential animation.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The overview MUST prioritize four cards: current portfolio, net contribution, total
  dividends, and primary pure benchmark.
- **FR-002**: Current portfolio MUST show value, absolute gain, percentage gain, and valuation
  freshness.
- **FR-003**: Net contribution MUST show external USD capital, total commission, and correct TRY
  return context.
- **FR-004**: Total dividends MUST show lifetime and year-to-date net income and link to details.
- **FR-005**: Primary benchmark MUST show current value, return, and signed difference from the real
  portfolio.
- **FR-006**: A global USD/TRY view switch MUST update all compatible values consistently.
- **FR-007**: The main chart MUST support value and return modes, selected benchmarks, date range,
  event markers, effective observation dates, and data-quality states.
- **FR-008**: Detailed navigation MUST include Overview, Assets, Dividends, Benchmark, and
  Transactions.
- **FR-009**: The Assets view MUST show open position quantity, average cost, value, allocation, and
  return without exposing misleading cost-basis fallbacks.
- **FR-010**: The Dividends view MUST show lifetime, year-to-date, monthly, symbol, DRIP/cash,
  gross, withholding, net, USD, and historical TRY information where available.
- **FR-011**: The Benchmark view MUST disclose the pure-alternative method and show capital, value,
  simple return, XIRR, TWR, and portfolio difference for each selection.
- **FR-012**: The Transactions view MUST distinguish capital flows, trades, commissions,
  dividends, sales, and withdrawals.
- **FR-013**: Users MUST be able to save a linked USD contribution and BUY in one flow without
  entering TRY.
- **FR-014**: Users MUST be able to record DRIP, cash dividend, sale, and withdrawal through
  type-specific forms.
- **FR-015**: Forms MUST preserve valid input on failure and identify the field and correction.
- **FR-016**: Every asynchronous region MUST have distinct loading, empty, stale, partial, error,
  and success states.
- **FR-017**: Every financial summary MUST expose its as-of date and a path to methodology or source
  detail.
- **FR-018**: Desktop and mobile layouts MUST preserve all primary tasks without horizontal page
  overflow.
- **FR-019**: Primary interactions MUST be keyboard operable and expose meaningful accessible
  names, focus order, and non-color status cues.
- **FR-020**: Existing visual language MUST remain recognizable while hierarchy, spacing, numeric
  alignment, and responsive density improve.

### Key Entities

- **Dashboard Summary**: The four primary metric states for one currency and valuation date.
- **Performance Series**: Dated real or benchmark values and returns with coverage and freshness.
- **Event Marker**: A chart annotation tied to a source event and effective observations.
- **Dividend Summary**: Filtered lifetime, period, symbol, type, currency, and withholding totals.
- **Data Quality State**: Fresh, stale, fallback, partial, unavailable, or error status with reason.
- **Entry Draft**: The user-entered fields and validation state for a supported event flow.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: On standard desktop and mobile viewports, all four primary metrics are visible before
  detailed tables and no page-level horizontal scrolling occurs.
- **SC-002**: A user can identify current value, net contribution, lifetime dividends, and primary
  benchmark difference within 10 seconds of opening the dashboard.
- **SC-003**: Every dividend headline reconciles exactly with the currently visible filtered
  breakdown.
- **SC-004**: A combined USD contribution and BUY can be completed in under 60 seconds without a
  TRY field.
- **SC-005**: All primary navigation, filters, dialogs, and forms can be completed with keyboard
  input alone.
- **SC-006**: Every stale, fallback, partial, missing, or failed data state is communicated by text
  and never by color alone.
- **SC-007**: Desktop and mobile end-to-end checks complete all supported event flows and benchmark
  exploration without clipped controls or inaccessible actions.

## Assumptions

- The approved A — Focused Overview is the target; the analysis-desk and income-first alternatives
  are not separate dashboard modes.
- Correct calculation and data-quality contracts from feature 001 are available to the dashboard.
- The product remains Turkish-first and uses the existing design language and icon set.
- Advanced tax reporting, broker synchronization, and trading execution are outside this feature.
