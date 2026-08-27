# Implementation Plan: USD-Only Benchmark Management

**Branch**: `codex/004-market-data-hydration` | **Date**: 2026-08-27 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/005-usd-only-benchmark-management/spec.md`

## Summary

Remove the complete TRY/FX vertical while preserving the immutable USD event ledger, dividend
totals, and adjusted-close benchmark engine. Add authenticated owner-scoped benchmark
create/delete/reorder commands behind uncached route handlers, coordinate them with the browser
query cache, and expose a responsive accessible manager that permits an empty list. Finish by
dropping only legacy FX persistence through a verified reversible migration, strengthening
retained-row fingerprints, and recording loaded desktop/mobile production evidence.

## Technical Context

**Language/Version**: TypeScript 5 on Node.js 22

**Primary Dependencies**: Next.js 16.1 App Router, React 19, TanStack Query 5, Zod 4, Prisma 7.8,
Decimal.js 10, dnd-kit 6/10, Yahoo Finance 3

**Storage**: PostgreSQL 17 through Prisma; loopback host administration at `127.0.0.1:55437`

**Testing**: Vitest 4, Testing Library, Playwright 1.62, PostgreSQL integration fixtures, shell
backup/restore smoke checks

**Target Platform**: Linux Docker production server with responsive evergreen desktop/mobile web
clients; Windows development workspace

**Project Type**: Full-stack web application

**Performance Goals**: Benchmark manager opens from the dashboard without a page navigation;
confirmed mutations update all comparison regions in one refresh cycle; add/remove/move actions
require no more than two interactions after opening the manager.

**Constraints**: USD-only financial semantics; immutable source events; decimal persistence;
deterministic tests without live providers; pure adjusted-close benchmark methodology; empty list
must persist; shared market observations must survive definition deletion; session-derived
ownership; loopback-only database exposure; reversible production migration.

**Scale/Scope**: Personal authenticated portfolio with tens of benchmarks, hundreds of source
events, multi-year daily observations, four dashboard journeys, five owner-scoped benchmark
operations, one destructive schema removal, and desktop/mobile acceptance.

## Constitution Check

*GATE: Passed before Phase 0 and re-checked after Phase 1.*

| Principle or constraint | Design evidence | Gate |
|---|---|---|
| I. Financial correctness and explainability | USD-only contracts; deterministic formulas; adjusted-close benchmark semantics; localized missing-data states | PASS |
| II. Immutable source events and auditability | No source-event rewrite; cancellation remains compensating history; market provenance retained | PASS |
| III. Test-first financial engineering | Every behavioral task begins with focused failing tests; golden USD fixture and non-trading-day coverage remain | PASS |
| IV. Secure and private by default | Session-derived owner ID; cross-owner mutations rejected; database remains loopback-only; credentials stay environment-only | PASS |
| V. Reversible data and deployment changes | Fresh checksummed dump, rollback image, migration reconciliation, restore smoke, and abort/rollback gates | PASS |
| USD-only persistence and reporting | FX runtime/schema removed; financial events, APIs, charts, and displayed totals remain USD | PASS |
| Dividend and benchmark rules | Real dividend events never copied; benchmark distributions appear once through adjusted close; no synthetic commission | PASS |
| Workflow and quality gates | Spec, plan, ordered tasks, analysis, TDD, full local gates, production evidence, and final review precede merge | PASS |

**Post-design re-check**: The data model drops only `FxObservation`; contracts derive ownership
from the active session; quickstart requires full fingerprints and loaded evidence. No
constitution exception or complexity waiver is required.

## Project Structure

### Documentation (this feature)

```text
specs/005-usd-only-benchmark-management/
|-- plan.md
|-- research.md
|-- data-model.md
|-- quickstart.md
|-- contracts/
|   `-- benchmarks.openapi.yaml
|-- checklists/
|   `-- requirements.md
`-- tasks.md
```

### Source Code (repository root)

```text
prisma/
|-- schema.prisma
`-- migrations/

scripts/
|-- db-fingerprint.sql
`-- db-restore-smoke.sh

src/
|-- app/api/
|   |-- benchmarks/
|   |-- dividends/
|   `-- portfolio/
|-- components/dashboard/
|   |-- benchmark-manager.tsx
|   |-- benchmarks-panel.tsx
|   |-- dashboard-shell.tsx
|   `-- performance-explorer.tsx
|-- domain/portfolio/
|-- hooks/
|-- lib/
|   |-- api/
|   `-- market-data/
`-- services/
    |-- market-data/
    `-- portfolio/

tests/
|-- components/
|-- contract/
|-- e2e/
|-- fixtures/
|-- integration/postgres/
`-- unit/
```

**Structure Decision**: Keep the existing single Next.js application and its domain/service
boundaries. Route handlers map authenticated HTTP requests only; benchmark policy belongs in an
owner-scoped command service, market validation remains in the market-data service, and browser
cache coordination belongs in one benchmark hook. Existing repository abstractions continue to
supply ordered read models to the calculation engine.

## Phase 0: Research Decisions

Research is consolidated in [research.md](research.md). It resolves the removal boundary,
benchmark income semantics, owner-scoped concurrency, cache consistency, accessible ordering,
localized error handling, and reversible PostgreSQL migration. No clarification remains.

## Phase 1: Design and Contracts

- [data-model.md](data-model.md) defines the surviving USD entities, benchmark command invariants,
  cancellation state, analysis derivations, FX removal, and reconciliation evidence.
- [contracts/benchmarks.openapi.yaml](contracts/benchmarks.openapi.yaml) defines authenticated
  list/create/delete/reorder behavior and conflict/error classifications.
- [quickstart.md](quickstart.md) defines deterministic local validation, migration rehearsal,
  production preflight, deployment rollback, API checks, database exposure, and six loaded-state
  captures.

## Implementation Sequence

1. Make domain, market refresh, contracts, routes, formatting, filters, and dashboard rendering
   USD-only; remove obsolete quality-note and FX product paths.
2. Add tested owner-scoped benchmark commands, market validation, strict schemas, and route
   handlers.
3. Add one benchmark query/mutation cache contract and the accessible responsive manager with
   empty-state behavior.
4. Replace user-facing reversal copy with cancellation language and add localized retry paths.
5. Drop FX persistence through a versioned migration and strengthen shared full-row fingerprints
   plus corruption detection.
6. Run all quality gates, reconcile/deploy the reviewed commit, verify loopback exposure and
   deterministic APIs, capture six loaded production views, and request final review.

## Complexity Tracking

No constitution violation requires justification. The new command service and query hook are
focused boundaries within the existing architecture, not additional projects or competing sources
of truth.
