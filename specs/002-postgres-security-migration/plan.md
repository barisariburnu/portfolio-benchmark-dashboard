# PostgreSQL Security Migration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:executing-plans` to implement
> this plan task-by-task. Steps are tracked in [tasks.md](tasks.md).

**Branch**: `002-postgres-security-migration` | **Date**: 2026-08-26 |
**Spec**: [spec.md](spec.md)

**Goal**: Move real data from SQLite to a private PostgreSQL service, harden authentication and
startup, provide DBeaver-over-SSH access, and establish verified backup, reconciliation, cutover,
and rollback operations.

**Architecture**: Prisma 7 uses the PostgreSQL provider with `@prisma/adapter-pg`; Docker Compose
binds PostgreSQL to `127.0.0.1:55437` and the app to loopback behind Caddy. A one-shot importer
reads a frozen SQLite backup, writes the normalized schema transactionally, and emits a machine-
readable reconciliation report before cutover.

**Tech Stack**: PostgreSQL 17, Docker Compose, Prisma 7.8, pg, @prisma/adapter-pg,
@node-rs/argon2, jose, TypeScript/tsx, Vitest, Playwright.

## Summary

Replace SQLite and `db push --accept-data-loss` with committed PostgreSQL migrations and
`prisma migrate deploy`. Add exact Decimal columns and feature-001 source-event entities. Keep
legacy password verification only for one-time login rehash, remove trusted request headers,
require secrets, disable registration by default, and add rate limiting. Backups use custom-format
`pg_dump` and automated restore/reconciliation checks.

## Technical Context

**Language/Version**: TypeScript 5 on Node.js 22; POSIX shell for server runbooks

**Primary Dependencies**: Prisma 7.8, @prisma/adapter-pg 7.8, pg, @node-rs/argon2, jose 6,
better-sqlite3 for one-shot import

**Storage**: PostgreSQL 17 with named Docker volume; frozen SQLite file as migration source only

**Testing**: Vitest unit/integration tests, disposable PostgreSQL container, Playwright auth smoke

**Target Platform**: Linux Docker host, Caddy reverse proxy, DBeaver desktop over SSH

**Project Type**: Full-stack web application plus operational migration and backup scripts

**Performance Goals**: Application becomes healthy within 60 seconds; import/reconciliation for
100,000 source rows completes within 10 minutes

**Constraints**: No public DB listener, default host port 55437, no tracked secrets, no destructive
production schema push, exact reconciliation required

**Scale/Scope**: One production instance, personal financial data, daily backup, 30-day local
retention by default

## Constitution Check

| Gate | Evidence before design | Post-design result |
|------|------------------------|--------------------|
| Exact financial persistence | Decimal schema and explicit importer conversions | PASS: reconciliation checks every financial aggregate |
| Source events are auditable | Stable legacy IDs and migration report | PASS: source ID mapping retained |
| Security is private by default | Loopback bindings, SSH tunnel, mandatory secrets | PASS: public-port negative test included |
| Changes are reversible | Frozen backup, prior image, rollback runbook | PASS: restore rehearsal is a release gate |
| Test-first | Disposable DB, migration fixtures, auth boundary tests | PASS: quickstart defines evidence |

## Project Structure

### Documentation (this feature)

```text
specs/002-postgres-security-migration/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/reconciliation-report.schema.json
└── tasks.md
```

### Source Code (repository root)

```text
prisma/
├── schema.prisma
└── migrations/
scripts/
├── migrate-sqlite-to-postgres.ts
├── reconcile-migration.ts
├── db-backup.sh
└── db-restore-smoke.sh
src/
├── lib/
│   ├── db.ts
│   ├── env.ts
│   └── auth.ts
├── services/auth/login-throttle.ts
└── app/api/auth/
    ├── login/route.ts
    ├── register/route.ts
    ├── logout/route.ts
    └── password/route.ts
tests/
├── fixtures/legacy-portfolio.db
├── unit/auth/
├── integration/postgres/
└── e2e/auth.spec.ts
docker-compose.yml
Dockerfile
entrypoint.sh
.env.example
docs/runbooks/
├── postgres-dbeaver.md
├── database-backup-restore.md
└── production-cutover.md
```

**Structure Decision**: Keep infrastructure in the existing single-compose project. Migration and
reconciliation are explicit scripts rather than hidden startup behavior; production startup only
applies committed migrations.

## Complexity Tracking

No constitution violations require exceptions.
