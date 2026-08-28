# PostgreSQL Backup and Restore Runbook

## Scope and safety boundary

The database contains private financial history. Backups stay in the host directory configured by
`BACKUP_HOST_DIR` (default `./backups` beside the Compose file), are mounted at `/backups`, and must
never be committed or copied to a public location. The backup script uses a restrictive umask,
sets artifacts to mode `600`, writes PostgreSQL custom-format dumps, and retains 30 days by default.

Set the host directory to an absolute owner-controlled path in production and verify that it is not
served by the web server. The application and PostgreSQL ports remain loopback-only.

The USD-only migration intentionally removes every `FxObservation` row by dropping only that
table. Before applying it, create and checksum a fresh custom-format dump and record the currently
running application image digest/tag. Treat that pre-migration dump and rollback image as one
inseparable rollback pair; an old image must never start against the post-drop database.

## Daily backup

1. Confirm the stack and PostgreSQL health:

   ```sh
   docker compose ps
   docker exec portfolio-benchmark-postgres pg_isready
   ```

2. Run the backup inside the application container:

   ```sh
   docker exec portfolio-benchmark-app /app/scripts/db-backup.sh
   ```

3. Require all three success lines in the captured job output: `BACKUP_STATUS=SUCCESS`,
   `BACKUP_DUMP=...`, and `BACKUP_CHECKSUM=...`. A successful run creates
   `portfolio-YYYYMMDDTHHMMSSZ.dump` and the adjacent `.sha256` file.

4. Verify a selected artifact without printing database credentials:

   ```sh
   cd "$BACKUP_HOST_DIR"
   sha256sum -c portfolio-YYYYMMDDTHHMMSSZ.dump.sha256
   ```

Schedule step 2 daily with the host's existing systemd timer or scheduler. Capture stdout/stderr and
alert when the exit status is nonzero or `BACKUP_STATUS=SUCCESS` is absent. Do not put credentials in
the scheduler command; the container receives them from the protected Compose environment.

`BACKUP_RETENTION_DAYS` defaults to `30`. Rotation only removes files matching the application's
dated `.dump` and `.dump.sha256` patterns inside `/backups`.

## Restore smoke test

Never restore over production. The script refuses a target containing any public base table.

1. Choose the dump, verify its checksum, and create a new temporary database with the admin role.
   Use a unique name such as `portfolio_restore_YYYYMMDD`. The app role must be able to connect and
   create schema objects in that database before continuing.
2. Run the smoke test in the app container. Supply internal PostgreSQL URLs out of band; do not put
   them in tracked shell history or documentation:

   ```sh
   docker exec \
     -e SOURCE_DATABASE_URL="$DATABASE_URL" \
     -e RESTORE_DATABASE_URL="$RESTORE_DATABASE_URL" \
     portfolio-benchmark-app \
     /app/scripts/db-restore-smoke.sh \
     /backups/portfolio-YYYYMMDDTHHMMSSZ.dump
   ```

3. Require `RESTORE_STATUS=VERIFIED`. The script verifies the checksum and archive, proves the
   target is empty, restores without changing ownership, deploys committed Prisma migrations,
   rejects unfinished/missing migrations, and runs `scripts/db-fingerprint.sql` against both
   databases. The single-row fingerprint compares retained counts and totals; every persisted
   owner, setting, capital-flow, trade, dividend, benchmark, and market-observation field; open
   quantities; and orphan ownership. Nullable values use explicit sentinels and timestamps use
   epoch text, so a same-count field change cannot pass as an equivalent restore. There is no FX
   digest after the intentional table removal.
4. Preserve the automated negative test that increases one restored trade commission by `0.01`,
   proves the trade count is unchanged, and requires the full trade digest to change.
5. Save secret-free command output with the release evidence, then terminate connections and drop
   only the explicitly named temporary restore database.

Database administration remains private. On the server PostgreSQL is reachable only at
`127.0.0.1:55437`; remote DBeaver access must use the SSH tunnel and loopback endpoint documented
in `docs/runbooks/postgres-dbeaver.md`, never a public database listener.

## Failure handling

- A failed dump removes temporary and incomplete final artifacts and exits nonzero.
- A checksum, archive, migration, orphan, or reconciliation failure blocks release/cutover.
- Disk exhaustion or an unwritable directory must be fixed before retrying; never redirect a backup
  to `/`, the repository, or a public web directory.
- Keep the newest verified dump, its checksum, the frozen SQLite backup, and the exact paired
  rollback application image until the owner accepts the cutover.
