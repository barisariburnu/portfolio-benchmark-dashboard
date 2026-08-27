<!--
Sync Impact Report
- Version change: 1.0.0 -> 2.0.0
- Modified principles:
  - I. Financial Correctness and Explainability (removed mandatory TRY/FX derivation)
  - II. Immutable Source Events and Auditability (market observations only)
  - III. Test-First Financial Engineering (USD-only golden fixture)
- Modified sections:
  - Financial and Data Constraints (USD-only reporting and persistence)
- Removed sections: none
- Follow-up TODOs: none
-->
# Portfolio Benchmark Dashboard Constitution

## Core Principles

### I. Financial Correctness and Explainability

Every displayed monetary value and return MUST be reproducible from immutable source events,
dated market data, and a documented formula. USD is the sole input, ledger, calculation, and
reporting currency; the product MUST NOT require or derive TRY values or foreign-exchange rates.
Benchmark calculations MUST use the same external capital timing as the real portfolio, MUST NOT
copy real-portfolio dividends into alternatives, and MUST state whether total-return data includes
reinvested benchmark distributions. Missing data MUST produce a visible status, never a silent
estimate. Financial correctness takes precedence over presentation convenience or backward
compatibility.

### II. Immutable Source Events and Auditability

Deposits, withdrawals, trades, commissions, cash dividends, and reinvested dividends MUST remain
distinct source events with stable identifiers and timestamps. Derived summaries and charts MUST
be recomputable from those events; they MUST NOT become competing sources of truth. Corrections
MUST preserve an audit trail or be captured by an explicit, attributable replacement operation.
Market observations MUST retain source, observation date, fetch time, and freshness state.
User-visible cancellation language MUST make clear that a compensating event preserves the
original record.

### III. Test-First Financial Engineering (NON-NEGOTIABLE)

All changes to portfolio accounting, benchmark simulation, XIRR, TWR, migration, or authentication
MUST follow red-green-refactor: write a focused failing test, confirm the expected failure,
implement the smallest correct change, and rerun the relevant suite. A manually verified golden
portfolio fixture MUST cover USD contributions, commission, DRIP, cash dividend, sale, withdrawal,
and a non-trading day. Regression tests MUST be deterministic and MUST NOT depend on a live
market-data provider.

### IV. Secure and Private by Default

The application and database MUST bind to loopback interfaces unless an authenticated reverse
proxy or SSH tunnel is the explicit boundary. Production secrets MUST be mandatory environment
inputs and MUST never have usable fallback values in source control. Passwords MUST use a
memory-hard password hash; session cookies MUST be HttpOnly and Secure in production; public
registration MUST be disabled by default. Authentication, authorization, input validation, and
rate-limit failures MUST be tested at their boundaries. Real portfolio data and database backups
MUST be treated as sensitive personal financial information.

### V. Reversible Data and Deployment Changes

Every schema or production-data change MUST have a pre-change backup, a versioned migration, a
reconciliation procedure, and a documented rollback path. Destructive schema synchronization
flags are forbidden in production. SQLite-to-PostgreSQL migration is complete only when row
counts, ownership, settings, transaction totals, dividend totals, and representative dashboard
outputs reconcile. A deployment MUST pass health, authentication, data-freshness, calculation,
desktop, and mobile smoke checks before the previous release or backup is retired.

## Financial and Data Constraints

- User-entered capital flows MUST be USD amounts; TRY investment input MUST NOT be required.
- Persisted portfolio events, benchmark definitions, API contracts, and user-facing financial
  outputs MUST be USD-only. Legacy TRY/FX fields and observations MUST be removed through a
  versioned, reconciled migration once production data has been verified as not depending on them.
- Monetary amounts, prices, and quantities MUST use explicit decimal precision. Binary
  floating-point values MUST NOT be introduced into persisted financial calculations.
- A normal BUY contribution equals `price * quantity + commission`; commission is an expense and
  MUST NOT be treated as an invested asset in either the real or alternative portfolio.
- Real DRIP and cash-dividend events MUST NOT be transferred to a pure alternative benchmark.
  Each benchmark MUST earn only its own distributions through adjusted total-return observations,
  with no synthetic DRIP commission.
- An unavailable event-date market price MUST use the first subsequent trading observation when
  the product contract permits it; an absolute nearest-date lookup is forbidden.
- Lifetime and year-to-date dividends MUST be reportable in USD by symbol and DRIP versus cash
  without double-counting income in portfolio profit.
- PostgreSQL host access MUST default to `127.0.0.1:55437`; remote administration MUST use an SSH
  tunnel. Any change to that binding requires an explicit security review.

## Development Workflow and Quality Gates

Every material feature starts with an approved specification, implementation plan, and
dependency-ordered task list. Tasks that change behavior MUST include unit or contract tests before
implementation. Financial-engine changes require golden-fixture coverage; persistence changes
require integration and migration tests; user-flow changes require responsive end-to-end tests.

Before merge or deployment, the implementer MUST run formatting/linting, type checking, unit
tests, integration tests, production build, migration reconciliation, and applicable end-to-end
tests. Failures MUST be fixed or explicitly documented and approved; they MUST NOT be hidden by
loosening assertions. Commits SHOULD be small enough that each one represents a reviewable,
independently verified change.

## Governance

This constitution supersedes local conventions and implementation shortcuts. Amendments require
an updated Sync Impact Report, a semantic-version change, and user approval when they alter
financial meaning, security boundaries, or data-retention behavior. MAJOR versions redefine or
remove a principle, MINOR versions add or materially expand a principle, and PATCH versions clarify
wording without changing obligations.

Every specification and plan MUST include a Constitution Check. Code review and deployment review
MUST cite evidence for applicable principles. Complexity that conflicts with these rules requires
a written rationale and a simpler alternative analysis in the feature plan.

**Version**: 2.0.0 | **Ratified**: 2026-08-26 | **Last Amended**: 2026-08-27
