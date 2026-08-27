# Auditable Market Data Hydration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:executing-plans` to implement
> this plan task-by-task. Steps are tracked in [tasks.md](tasks.md).

**Branch**: `codex/004-market-data-hydration` | **Date**: 2026-08-27 |
**Spec**: [spec.md](spec.md)

**Goal**: Make the production portfolio and pure benchmarks calculable from automatically
hydrated, retained, and traceable daily market and USD/TRY observations while restoring the
user's migrated benchmark definitions.

**Architecture**: An authenticated read first loads source events and benchmark definitions,
then invokes a server-only observation synchronizer. The synchronizer decides whether the
requested range needs refresh, obtains daily histories through a typed provider, validates and
maps raw close, adjusted close, and FX values, and atomically upserts them into PostgreSQL before
the existing deterministic calculation services read them. Legacy benchmark settings are
normalized into first-class definitions both in the importer and in a versioned production
backfill migration.

**Tech Stack**: TypeScript 5, Node.js 22, Next.js 16.1 Route Handlers, React 19, Prisma 7.8,
PostgreSQL 17, `yahoo-finance2` 3.x class API, Decimal.js, Vitest 4, Playwright 1.62.

## Summary

The new calculation engine correctly consumes persisted observations, but production has zero
market observations because no provider-to-persistence path was implemented. The SQLite import
also preserved benchmark settings without creating the `BenchmarkDefinition` rows consumed by
the new engine. This feature adds an idempotent sync-on-read path, batch conflict-safe observation
storage, deterministic provider adapters, explicit refresh-failure behavior, benchmark restoration
and reconciliation, and route-level quality details without placing live network calls in domain
tests.

## Technical Context

**Language/Version**: TypeScript 5 on Node.js 22

**Primary Dependencies**: Next.js 16.1.1, React 19, Prisma Client 7.8 with PostgreSQL adapter,
`yahoo-finance2` 3.x, Decimal.js 10.6

**Storage**: PostgreSQL 17 for retained observations and benchmark definitions; frozen SQLite is
read-only migration input

**Testing**: Vitest unit, contract, and disposable-PostgreSQL integration tests; Playwright desktop
and mobile acceptance tests; provider responses are deterministic fixtures

**Target Platform**: Dockerized Linux server behind the existing authenticated HTTPS tunnel;
modern desktop and mobile browsers

**Project Type**: Full-stack web application with server-only external market-data integration
and deterministic domain calculations

**Performance Goals**: First production hydration for the current dataset completes within 15
seconds; unchanged same-day dashboard reads complete within 2 seconds; daily histories are written
in bounded batches

**Constraints**: No live provider dependency in automated tests; no invented price/FX fallback;
raw close for real holdings and adjusted close for benchmarks; explicit Decimal conversion;
PostgreSQL remains loopback-only on host port 55437; refresh failures cannot delete retained data

**Scale/Scope**: One current user, two open holding symbols, 11 benchmark symbols, approximately
one year of daily history, and fewer than 10,000 observation rows; interfaces remain multi-user
safe

## Constitution Check

*GATE: Passed before research and re-checked after design.*

| Gate | Evidence before design | Post-design result |
|------|------------------------|--------------------|
| Financial correctness and explainability | Raw, adjusted, and FX roles are distinct; missing data has no numeric fallback | PASS: provider adapter, retained metadata, and structured quality contract keep every used observation traceable |
| Immutable source events and auditability | Refresh does not rewrite source events | PASS: only uniquely keyed observation rows and benchmark definitions change; source/date/fetch metadata remain retained |
| Test-first financial engineering | Provider calls are behind interfaces and fixtures | PASS: every mapper, refresh decision, persistence path, migration, and route behavior has a red-green task before implementation |
| Secure and private by default | Refresh runs only after authenticated route access; DB binding is unchanged | PASS: no client-side provider calls or new public endpoint/port; ownership filters remain mandatory |
| Reversible data and deployment changes | Existing SQLite freeze and PostgreSQL backup are retained | PASS: versioned backfill, reconciliation update, new pre-deploy dump, restore smoke, and prior image rollback are release gates |
| Explicit decimal precision | Provider numbers cross a typed Decimal mapper before persistence | PASS: schema precision and domain constructors reject invalid/non-positive values |
| Benchmark financial meaning | Pure alternatives require adjusted total-return observations and external flows only | PASS: restored definitions use `pure-adjusted-close`; real dividends remain excluded |

## Project Structure

### Documentation (this feature)

```text
specs/004-market-data-hydration/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── portfolio-observation-refresh.openapi.yaml
├── checklists/requirements.md
└── tasks.md
```

### Source Code (repository root)

```text
prisma/
└── migrations/<timestamp>_restore_legacy_benchmarks/migration.sql
scripts/
├── migrate-sqlite-to-postgres.ts
└── reconcile-migration.ts
src/
├── app/api/portfolio/
│   ├── route.ts
│   └── timeseries/route.ts
├── app/api/
│   ├── exchange-rate/route.ts
│   └── prices/route.ts
├── domain/portfolio/
│   └── observation-error.ts
├── lib/market-data/
│   ├── types.ts
│   ├── yahoo-client.ts
│   └── yahoo-provider.ts
├── lib/yahoo-finance.ts
└── services/
    ├── market-data/
    │   ├── ensure-observations.ts
    │   ├── observation-refresh-store.ts
    │   └── prisma-observation-refresh-store.ts
    └── migration/
        └── legacy-benchmarks.ts
tests/
├── contract/
│   └── portfolio-route.test.ts
├── integration/postgres/
│   ├── observation-refresh-store.test.ts
│   └── sqlite-import.test.ts
├── unit/lib/market-data/
│   └── yahoo-provider.test.ts
├── unit/services/market-data/
│   └── ensure-observations.test.ts
└── unit/services/migration/
    └── legacy-benchmarks.test.ts
```

**Structure Decision**: Keep the existing single Next.js application and pure domain engine.
External retrieval, refresh policy, and persistence receive separate server-only units so provider
behavior can change without touching formulas, routes remain thin authenticated adapters, and
tests can substitute deterministic provider/store fixtures.

## Complexity Tracking

No constitution violations require exceptions. A separate refresh service is necessary because
putting live provider calls in the calculation engine would break deterministic replay and tests;
a scheduled worker or new queue is intentionally deferred because sync-on-read meets the current
scale and operational needs.
