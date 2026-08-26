# Quickstart Validation: PostgreSQL Security Migration

## Local prerequisites

- Docker Engine with Compose
- A frozen copy of the SQLite database, never the writable production file
- Generated development secrets in an untracked `.env`

## Development validation

1. Run `docker compose --profile test up -d postgres-test`.
   Expected: the test database becomes healthy on its loopback-only test port.
2. Run `npm run db:migrate:test`.
   Expected: committed migrations apply to an empty target; no `db push` command is used.
3. Run `npm run test:integration -- tests/integration/postgres`.
   Expected: Decimal round trips, required ownership, constraints, and concurrent writes pass.
4. Run `npm run migrate:sqlite -- --source tests/fixtures/legacy-portfolio.db --dry-run`.
   Expected: no target changes and a valid reconciliation preview.
5. Run the same command with `--apply --report .artifacts/reconciliation.json`.
   Expected: status is `VERIFIED` and validates against
   [reconciliation-report.schema.json](contracts/reconciliation-report.schema.json).
6. Run `npm run test:unit -- tests/unit/auth` and
   `npm run test:e2e -- tests/e2e/auth.spec.ts`.
   Expected: secret validation, Argon2id upgrade, cookies, registration gate, rate limit, and
   logout tests pass.

## Network validation

1. On the host, connect to `127.0.0.1:55437` with the admin role.
2. From the owner workstation, configure DBeaver SSH forwarding:
   - SSH host: production server
   - Remote database host: `127.0.0.1`
   - Remote database port: `55437`
   - Database credentials: values supplied out of band
3. Verify a direct connection to `PUBLIC_SERVER_IP:55437` is refused.
4. Verify the web app remains reachable only through the configured HTTPS reverse proxy.

## Backup and rollback rehearsal

1. Run `scripts/db-backup.sh`; verify dump and checksum artifacts.
2. Run `scripts/db-restore-smoke.sh <dump>`; verify migration and feature-001 reconciliation.
3. Record the previous image tag, Compose file, SQLite checksum, PostgreSQL dump, and cutover time.
4. Follow `docs/runbooks/production-cutover.md` in staging.
5. Trigger the documented rollback rehearsal and confirm the prior release is healthy in under
   15 minutes.

Production cutover is forbidden unless every step above passes and the current production password
and JWT signing secret are rotated afterward.
