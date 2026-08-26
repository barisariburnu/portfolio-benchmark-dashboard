# Research: PostgreSQL Security Migration

## Decision 1: Stay on Prisma 7.8 during the database move

**Decision**: Keep the repository's Prisma 7.8 line and replace the SQLite adapter with
`@prisma/adapter-pg` plus `pg`. Do not combine the provider migration with Prisma 8.

**Rationale**: Prisma 7 requires driver adapters and supports PostgreSQL 17. A simultaneous ORM
major upgrade would enlarge the rollback surface without user value.

**Alternatives considered**: Upgrade to Prisma 8 during migration (rejected as unrelated risk);
raw SQL for all application access (rejected because current routes use Prisma).

**Primary sources**:
- https://docs.prisma.io/docs/guides/upgrade-prisma-orm/v7
- https://www.prisma.io/docs/orm/v7/reference/supported-databases

## Decision 2: Versioned migrations only

**Decision**: Generate and review migrations in development, commit the full migration history,
and run only `prisma migrate deploy` during container startup.

**Rationale**: Production `migrate deploy` applies pending history without reset. The current
`db push --accept-data-loss` violates the reversible-data gate.

**Alternatives considered**: Continue db push (destructive); run migrate dev in production
(explicitly unsuitable for production).

**Primary sources**:
- https://www.prisma.io/docs/cli/v7/migrate/deploy
- https://docs.prisma.io/docs/orm/v7/prisma-migrate/workflows/development-and-production

## Decision 3: PostgreSQL 17 with loopback-only host publication

**Decision**: Use PostgreSQL 17 and Compose publication
`127.0.0.1:${POSTGRES_HOST_PORT:-55437}:5432`. DBeaver connects to remote host
`127.0.0.1:55437` through its SSH tunnel.

**Rationale**: Docker service networking lets the app use port 5432 internally; host publication
is unique and remains unreachable directly from the public network.

**Alternatives considered**: Public listener with password (unnecessary exposure); SQLite host file
(does not meet the selected PostgreSQL requirement).

**Primary sources**:
- https://www.postgresql.org/docs/17/runtime-config-connection.html
- https://www.postgresql.org/docs/17/auth-pg-hba-conf.html

## Decision 4: Transactional, idempotent one-shot importer

**Decision**: Freeze and checksum the SQLite source; read it directly with better-sqlite3; write an
empty PostgreSQL target in a transaction; preserve IDs; create normalized capital/dividend events;
abort on any conversion or reconciliation failure.

**Rationale**: Prisma supports one data source per schema, so a purpose-built importer makes the
cross-provider boundary explicit and testable.

**Alternatives considered**: CSV copy (loses typed relationships and audit mapping); mutate the live
SQLite file (unsafe); dual-write cutover (unnecessary at current scale).

## Decision 5: Argon2id with transparent legacy rehash

**Decision**: New passwords use Argon2id. A valid legacy salted-SHA256 hash is accepted only by a
dedicated compatibility verifier and is immediately replaced after successful login.

**Rationale**: Users retain access while weak hashes disappear through normal authentication.

**Alternatives considered**: Force reset before cutover (avoidable lockout); retain SHA256
(insufficient password hashing).

## Decision 6: Mandatory secret and server-verified identity

**Decision**: Validate environment configuration at startup, require at least 32 random bytes for
JWT signing, use secure HttpOnly SameSite=Lax cookies in production, and verify the cookie for each
protected request. Never trust externally supplied `x-user-*` headers.

**Rationale**: The current default JWT secret and trusted headers can cross the application
security boundary.

**Primary sources**:
- https://nextjs.org/docs/app/guides/authentication
- https://nextjs.org/docs/app/api-reference/functions/cookies

## Decision 7: Logical backups with restore evidence

**Decision**: Create daily custom-format `pg_dump` artifacts, integrity metadata, and a
restore-smoke job into an empty disposable database. Retain 30 daily artifacts unless the owner
changes policy.

**Rationale**: A backup is only accepted when restore and reconciliation are proven.

**Primary source**: https://www.postgresql.org/docs/17/backup-dump.html
