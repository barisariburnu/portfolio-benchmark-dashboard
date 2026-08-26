# Portfolio Modernization Implementation Roadmap

This roadmap resolves dependencies among the three Spec Kit features. It is the governing execution
order when an individual feature plan appears to permit work earlier.

## Delivery Sequence

### Stage A — Shared Test Foundation and Pure Financial Domain

1. Complete feature 001 setup and foundational tasks T001-T009.
2. Build the real-portfolio, pure-benchmark, dividend, and return calculations with fixture-driven
   tests, without coupling the domain engine to Prisma or live market calls.
3. Keep all financial JSON values as decimal strings and retain tagged observation dates/quality.

**Gate A**: Golden fixtures prove USD/TRY attribution, commissions, adjusted-close benchmarks,
dividend reconciliation, XIRR/TWR, and missing-data behavior. Complete analysis is under 1 second.

### Stage B — PostgreSQL, Migration, and Security Foundation

1. Complete feature 002 T001-T038 against disposable and production-copy data only.
2. Publish PostgreSQL solely on `127.0.0.1:55437`; DBeaver uses an SSH tunnel.
3. Rehearse backup, import, reconciliation, authentication hardening, restore, and rollback before
   changing production traffic.

**Gate B**: A frozen copy of the tracked SQLite database imports with a `VERIFIED` reconciliation
report; public database access fails; restore and authentication suites pass.

### Stage C — Persisted Portfolio APIs

1. Wire feature 001 services to the PostgreSQL repositories from Stage B.
2. Complete feature 001 T015-T020, including authenticated `POST /api/capital-flows` and the atomic
   linked USD `DEPOSIT + BUY` endpoint.
3. Complete benchmark, dividend, timeseries, contract, and performance tasks through T040.

**Gate C**: All 25 feature-001 functional requirements have direct API/domain coverage. Normal BUY
commission is excluded from benchmark investable cash, actual DRIP/cash dividends are not copied,
and benchmark adjusted-close total return supplies only the benchmark's own distributions.

### Stage D — Focused Dashboard

1. Complete feature 003 against stable feature-001 contracts; never recompute financial values in
   React components.
2. Deliver the approved “A — Odaklı Özet” hierarchy, total dividend area, responsive flows, and
   accessible event entry.
3. Verify every shadcn component against its current CLI documentation before use.

**Gate D**: Desktop/mobile/component/accessibility suites pass; the four headline values can be
identified within 10 seconds and linked investment entry completes within 60 seconds.

### Stage E — Production Cutover

1. Run feature 002 T039-T040 and obtain explicit production cutover approval.
2. Freeze writes, create protected SQLite and PostgreSQL backups, migrate, reconcile, smoke-test,
   switch traffic, and observe.
3. Rotate the shared login password plus JWT/database secrets and invalidate previous sessions.
4. Only after acceptance, complete T042 and remove `db/portfolio.db` from Git tracking while keeping
   the protected external backup and documented recovery path.

**Gate E**: Production numbers reconcile, HTTPS login and dashboard smoke tests pass, DBeaver works
only through the approved tunnel, and rollback remains executable.

## Cross-Feature Requirement Ownership

| Requirement / success criterion | Primary owner | Dependency / verification |
| --- | --- | --- |
| Historical TRY contribution and real TRY return | Feature 001 | Feature 002 preserves exact event and FX precision |
| Pure adjusted-close benchmark | Feature 001 | Feature 003 only renders the API result |
| Capital-flow creation and atomic linked investment | Feature 001 T017-T020 | Feature 002 PostgreSQL transaction/repository primitives |
| Existing SQLite data preserved | Feature 002 T011-T018 | Feature 001 golden totals are reconciliation inputs |
| Total dividends, lifetime/YTD and breakdowns | Feature 001 API/domain | Feature 003 T025-T028 presentation |
| Analysis response under 1 second | Feature 001 T038 | Fixture-backed performance gate |
| Four key values found within 10 seconds | Feature 003 T043 | Observed/timed signed-in usability test |
| Linked investment completed within 60 seconds | Feature 003 T044 | Feature 001 atomic endpoint and feature 002 persistence |

## Repository and Package Safety

- npm and `package-lock.json` are the single package-manager contract for local, CI, and Docker
  builds. Remove `bun.lock` only after a clean npm install, tests, and production build succeed.
- `.artifacts/`, `.superpowers/`, local worktrees, backups, and reconciliation outputs remain outside
  Git because they may contain real portfolio or operational data.
- Spec Kit inputs (`.agents/`, `.specify/`, and `specs/`) are versioned; production secrets and raw
  financial evidence are not.
- Feature work runs in an isolated Git worktree. Production deployment and cutover require a
  separate explicit approval after staging evidence is reviewed.
