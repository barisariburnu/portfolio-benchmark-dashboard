# Tasks: PostgreSQL Security Migration

**Input**: [spec.md](spec.md), [plan.md](plan.md), [research.md](research.md),
[data-model.md](data-model.md), and
[reconciliation contract](contracts/reconciliation-report.schema.json)

**Tests**: Mandatory. Database, migration, authentication, network, backup, and rollback behavior
must fail under test before implementation.

## Phase 1: Setup

- [ ] T001 Standardize the repository on npm; add @prisma/adapter-pg, pg, @node-rs/argon2, tsx, and test dependencies; retain better-sqlite3 only for migration tooling; generate package-lock.json; verify install/build; and only then remove bun.lock
- [ ] T002 [P] Add validated non-secret configuration keys and localhost examples to .env.example
- [ ] T003 [P] Add PostgreSQL unit/integration/e2e scripts to package.json
- [ ] T004 Add an isolated postgres-test service and healthcheck to docker-compose.yml

## Phase 2: Foundational Persistence

- [ ] T005 [P] Write failing required-secret, URL, port, and registration configuration tests in tests/unit/env.test.ts
- [ ] T006 Implement fail-fast typed environment parsing in src/lib/env.ts
- [ ] T007 Write failing Decimal round-trip, ownership, uniqueness, and event-relationship tests in tests/integration/postgres/schema.test.ts
- [ ] T008 Replace the SQLite provider and Float schema with PostgreSQL, Decimal fields, required user ownership, CapitalFlow, Trade, DividendEvent, BenchmarkDefinition, observation, and AuthThrottle models in prisma/schema.prisma
- [ ] T009 Generate and review the initial PostgreSQL migration in prisma/migrations/ and commit migration_lock.toml
- [ ] T010 Replace src/lib/db.ts with PrismaPg adapter construction and bounded pg pool configuration

**Checkpoint**: An empty disposable PostgreSQL target migrates and passes schema tests.

## Phase 3: User Story 1 - Preserve Every Portfolio Record (P1) MVP

**Independent Test**: The legacy fixture imports into an empty target and produces a VERIFIED
report with exact counts, totals, ownership, and open quantities.

- [ ] T011 [P] [US1] Create a scrubbed deterministic SQLite migration fixture at tests/fixtures/legacy-portfolio.db
- [ ] T012 [P] [US1] Write failing JSON-schema and required-check tests in tests/integration/postgres/reconciliation-report.test.ts
- [ ] T013 [US1] Write failing dry-run, apply, idempotency, orphan, precision, and rollback tests in tests/integration/postgres/sqlite-import.test.ts
- [ ] T014 [US1] Implement frozen-source checksum, empty-target guard, and transactional importer in scripts/migrate-sqlite-to-postgres.ts
- [ ] T015 [US1] Implement legacy BUY-to-DEPOSIT and DRIP/cash-to-DividendEvent normalization in scripts/migrate-sqlite-to-postgres.ts
- [ ] T016 [US1] Implement exact counts, ownership, totals, quantities, and sampled-value comparisons in scripts/reconcile-migration.ts
- [ ] T017 [US1] Emit and validate reconciliation-report.schema.json output from both dry-run and apply modes
- [ ] T018 [US1] Run the importer against a copy of db/portfolio.db and save only the secret-free report under .artifacts/migration/

**Checkpoint**: Production-copy migration is VERIFIED; no live cutover occurs.

## Phase 4: User Story 2 - Administer PostgreSQL Safely (P2)

**Independent Test**: Host and SSH-tunneled DBeaver access succeed; direct public port access fails.

- [ ] T019 [P] [US2] Write Compose assertions for loopback bindings, unique names, volume, network, roles, and healthchecks in tests/integration/postgres/compose.test.ts
- [ ] T020 [US2] Add the dedicated PostgreSQL 17 service, named volume/network, least-privilege app role, and 127.0.0.1:55437 publication to docker-compose.yml
- [ ] T021 [US2] Bind the application host port to 127.0.0.1 and retain HTTPS proxy routing in docker-compose.yml and Caddyfile
- [ ] T022 [US2] Add public-port refusal and local-port success checks to scripts/network-smoke.sh
- [ ] T023 [US2] Document exact DBeaver SSH-tunnel fields and role boundaries without secrets in docs/runbooks/postgres-dbeaver.md

**Checkpoint**: DBeaver works only through the approved local/SSH path.

## Phase 5: User Story 3 - Use Hardened Authentication (P3)

**Independent Test**: Secret omission, legacy rehash, secure cookies, disabled registration, trusted
header spoofing, expiry, logout, and rate limiting all pass.

- [ ] T024 [P] [US3] Write failing Argon2id, legacy-upgrade, and constant-result auth tests in tests/unit/auth/password.test.ts
- [ ] T025 [P] [US3] Write failing throttle-window and privacy-key tests in tests/unit/auth/login-throttle.test.ts
- [ ] T026 [US3] Implement Argon2id hashing and one-time legacy verification upgrade in src/lib/auth.ts
- [ ] T027 [US3] Implement persisted login throttling in src/services/auth/login-throttle.ts
- [ ] T028 [US3] Require validated JWT secret and issue HttpOnly Secure SameSite=Lax expiring cookies in src/lib/auth.ts and src/app/api/auth/login/route.ts
- [ ] T029 [US3] Remove x-user-id/x-user-username trust and verify signed sessions in src/proxy.ts and protected route helpers
- [ ] T030 [US3] Gate src/app/api/auth/register/route.ts and src/app/register/page.tsx behind ALLOW_REGISTRATION=false by default
- [ ] T031 [US3] Add login, logout, registration, spoofed-header, rate-limit, and password-upgrade flows to tests/e2e/auth.spec.ts

**Checkpoint**: Existing owner can log in and is transparently rehashed; unauthorized paths fail.

## Phase 6: User Story 4 - Back Up, Deploy, and Roll Back (P4)

**Independent Test**: A dump restores into an empty target, reconciles, and the prior release can be
restored within the runbook target.

- [ ] T032 [P] [US4] Write backup filename, checksum, retention, failure, and restore-smoke tests in tests/integration/postgres/backup.test.ts
- [ ] T033 [US4] Implement custom-format dump, checksum, permissions, and 30-day retention in scripts/db-backup.sh
- [ ] T034 [US4] Implement empty-target restore plus migration/reconciliation checks in scripts/db-restore-smoke.sh
- [ ] T035 [US4] Replace entrypoint db push with prisma generate and prisma migrate deploy in entrypoint.sh and Dockerfile
- [ ] T036 [US4] Document backup scheduling and restore evidence in docs/runbooks/database-backup-restore.md
- [ ] T037 [US4] Document preflight, freeze, backup, import, reconcile, smoke, secret rotation, acceptance, and rollback in docs/runbooks/production-cutover.md
- [ ] T038 [US4] Execute the full staging quickstart and save secret-free evidence under .artifacts/cutover-rehearsal/

## Phase 7: Production Gate

- [ ] T039 Run typecheck, lint, unit, PostgreSQL integration, auth e2e, build, network, and restore suites from quickstart.md
- [ ] T040 Verify the exact production target, backup paths, port availability, and rollback image before requesting cutover approval
- [ ] T041 After approved cutover, rotate the shared login password and JWT/database secrets and invalidate prior sessions
- [ ] T042 Remove tracked db/portfolio.db only after acceptance while retaining the protected external backup and documenting recoverability

## Dependencies and Execution Order

- T001-T010 block all stories.
- US1 is the production data gate.
- US2 and US3 can proceed after foundational persistence and before final US1 production-copy check.
- US4 depends on schema migrations and reconciliation.
- T040-T042 require all story checkpoints and explicit production approval.

## Parallel Opportunities

- T002/T003, T005/T007, T011/T012, T019/T024, and T032/T036 touch separate files.
- Network hardening and auth unit work may proceed while migration integration tests run.

## MVP Scope

Phases 1-3 produce a verified PostgreSQL copy without changing production traffic. This is the safe
first delivery and review point.
