# UI Data Model: Focused Portfolio Dashboard

## DashboardFilters

- `currency: USD | TRY`
- `chartMode: VALUE | RETURN`
- `range: ALL | YTD | 1Y | 6M | 3M`
- `benchmarkSymbols: string[]`
- `activeTab: OVERVIEW | ASSETS | DIVIDENDS | BENCHMARK | TRANSACTIONS`

Currency and chart mode are URL-safe view preferences. They never alter server-side accounting.

## MetricCardModel

- `id: portfolio | contribution | dividends | primaryBenchmark`
- `label`
- `primaryValue?: formatted string`
- `secondaryValue?: formatted string`
- `trend?: positive | negative | neutral`
- `asOf?: date`
- `state: fresh | stale | partial | unavailable`
- `detailTarget?: tab or explanation`

Unavailable values have no numeric substitute.

## PerformancePointModel

- display date
- portfolio value/return
- keyed benchmark value/return
- source coverage
- event markers with requested and effective dates
- quality issues

## DividendViewModel

- lifetime and year-to-date net totals
- gross and withholding when known
- monthly buckets
- symbol buckets
- DRIP and cash buckets
- USD and historical TRY display values
- active filters and reconciliation state

## DataRegionState

`loading | empty | fresh | stale | partial | error | mutation-success`

Each state supplies a title, explanation, optional timestamp, and permitted action. Components use
this tagged model instead of combining unrelated booleans.

## EntryDraft

- event type
- market date
- symbol
- price, quantity, commission
- gross, withholding, net dividend
- USD contribution or withdrawal
- notes
- field errors and submission state

The combined investment flow creates a DEPOSIT and linked BUY. TRY is never a draft field.
