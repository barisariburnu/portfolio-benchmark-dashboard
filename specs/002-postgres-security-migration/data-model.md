# Data Model: PostgreSQL Security Migration

## Persisted application entities

### User

- `id: text primary key`
- `username: case-normalized unique text`
- `passwordHash: text`
- `passwordScheme: ARGON2ID | LEGACY_SHA256`
- `displayName?: text`
- audit timestamps

Relations: owns settings, capital flows, trades, dividends, and benchmark definitions.

### Setting

- `id, userId, key, value, updatedAt`
- Unique: `(userId, key)`
- `userId` is required after migration.

### CapitalFlow, Trade, DividendEvent, MarketObservation, FxObservation, BenchmarkDefinition

Use the entities and precision rules from
[feature 001](../001-correct-portfolio-benchmark/data-model.md). PostgreSQL columns use explicit
numeric precision: money `numeric(24,6)`, price/rate `numeric(24,8)`, quantity
`numeric(30,12)`. Market dates are SQL `date`; audit instants are timezone-aware timestamps.

### AuthThrottle

- `keyHash: text primary key` — keyed HMAC of normalized username plus trusted client address
- `failedCount: integer`
- `windowStartedAt, blockedUntil?, updatedAt: instant`

No raw password, token, or full request body is stored.

## Migration artifacts

### MigrationRun

Stored as a JSON report outside the application tables:

- run ID and version
- source path and SHA-256 checksum
- target database identity without password
- start/end time and status
- source/target counts and aggregates
- per-check results
- imported legacy-ID map summary

### BackupArtifact

- timestamped custom-format dump
- SHA-256 checksum
- database/schema version
- encrypted/protected filesystem location
- restore-test timestamp and result

## Migration transitions

1. `PREPARED`: source copied, checksum fixed, target proven empty.
2. `IMPORTING`: one target transaction writes users, settings, normalized source events.
3. `RECONCILING`: importer transaction committed; read-only comparisons execute.
4. `VERIFIED`: every required check passes and report is saved.
5. `FAILED`: target is not eligible for cutover; source and backup remain untouched.
6. `CUT_OVER`: application connection switches after backup and smoke gates.
7. `ROLLED_BACK`: prior app/source restored; failed target retained only for diagnosis.

Only `VERIFIED` can transition to `CUT_OVER`.
