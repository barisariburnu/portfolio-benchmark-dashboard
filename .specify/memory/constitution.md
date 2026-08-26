<!--
Sync Impact Report
- Version change: template -> 1.0.0
- Added principles:
  - I. Financial Correctness and Explainability
  - II. Immutable Source Events and Auditability
  - III. Test-First Financial Engineering
  - IV. Secure and Private by Default
  - V. Reversible Data and Deployment Changes
- Added sections:
  - Financial and Data Constraints
  - Development Workflow and Quality Gates
- Removed sections: none (template placeholders replaced)
- Follow-up TODOs: none
-->
# Portfolio Benchmark Dashboard Constitution

## Core Principles

### I. Financial Correctness and Explainability

Every displayed monetary value and return MUST be reproducible from immutable source events,
dated market data, dated foreign-exchange data, and a documented formula. USD is the input and
ledger currency; TRY values MUST be derived from the applicable historical or current USD/TRY
rate. Benchmark calculations MUST use the same external capital timing as the real portfolio,
MUST NOT copy real-portfolio dividends into alternatives, and MUST state whether total-return
data includes reinvested benchmark distributions. Missing data MUST produce a visible status,
never a silent estimate. Financial correctness takes precedence over presentation convenience or
backward compatibility.

### II. Immutable Source Events and Auditability

Deposits, withdrawals, trades, commissions, cash dividends, and reinvested dividends MUST remain
distinct source events with stable identifiers and timestamps. Derived summaries and charts MUST
be recomputable from those events; they MUST NOT become competing sources of truth. Corrections
MUST preserve an audit trail or be captured by an explicit, attributable replacement operation.
Market and FX observations MUST retain source, observation date, fetch time, and freshness state.

### III. Test-First Financial Engineering (NON-NEGOTIABLE)

All changes to portfolio accounting, benchmark simulation, FX conversion, XIRR, TWR, migration,
or authentication MUST follow red-green-refactor: write a focused failing test, confirm the
expected failure, implement the smallest correct change, and rerun the relevant suite. A manually
verified golden portfolio fixture MUST cover contributions, commission, DRIP, cash dividend,
sale, withdrawal, a non-trading day, and historical TRY conversion. Regression tests MUST be
deterministic and MUST NOT depend on a live market-data provider.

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
- Monetary amounts, prices, quantities, and FX rates MUST use explicit decimal precision. Binary
  floating-point values MUST NOT be introduced into persisted financial calculations.
- A normal BUY contribution equals `price * quantity + commission`; commission is an expense and
  MUST NOT be treated as an invested asset in either the real or alternative portfolio.
- Real DRIP and cash-dividend events MUST NOT be transferred to a pure alternative benchmark.
  Each benchmark MUST earn only its own distributions through adjusted total-return observations,
  with no synthetic DRIP commission.
- An unavailable event-date market price MUST use the first subsequent trading observation when
  the product contract permits it; an absolute nearest-date lookup is forbidden.
- Lifetime and year-to-date dividends MUST be reportable by symbol, DRIP versus cash, USD, and
  historical TRY equivalent without double-counting income in portfolio profit.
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

**Version**: 1.0.0 | **Ratified**: 2026-08-26 | **Last Amended**: 2026-08-26
