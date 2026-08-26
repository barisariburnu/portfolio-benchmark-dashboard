# Feature Specification: PostgreSQL Security Migration

**Feature Branch**: `002-postgres-security-migration`

**Created**: 2026-08-26

**Status**: Approved

**Input**: Replace the Dockerized SQLite store with PostgreSQL, permit safe DBeaver access through
SSH on a unique loopback port, migrate and reconcile real data, harden authentication, and retain
backup and rollback paths.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Preserve Every Portfolio Record (Priority: P1)

As the investor, I can move the application to the new database without losing or changing any
user, setting, transaction, dividend, cash-flow, or financial total.

**Why this priority**: Real financial history is irreplaceable and migration correctness is the
release gate.

**Independent Test**: Restore a copy of the production SQLite file, run the migration into an empty
target, and verify the signed reconciliation report for counts, ownership, totals, and sampled
dashboard results.

**Acceptance Scenarios**:

1. **Given** a protected SQLite backup, **When** migration runs, **Then** all supported records,
   identifiers, ownership, dates, notes, and precision-preserving values exist in PostgreSQL.
2. **Given** a completed import, **When** reconciliation runs, **Then** users, settings, event
   counts, BUY totals, commissions, dividends, and open quantities match exactly.
3. **Given** any failed reconciliation check, **When** release is evaluated, **Then** cutover is
   blocked and the existing application remains recoverable.

---

### User Story 2 - Administer PostgreSQL Safely (Priority: P2)

As the owner, I can connect from DBeaver through SSH while neither the application nor database is
directly exposed to the public network.

**Why this priority**: Host access is required, but exposing a personal financial database would be
an unacceptable tradeoff.

**Independent Test**: Confirm local host access on `127.0.0.1:55437), connect through a DBeaver SSH
tunnel, and prove that a direct remote connection to the database port fails.

**Acceptance Scenarios**:

1. **Given** the production stack is running, **When** the owner uses an SSH tunnel to
   `127.0.0.1:55437`, **Then** DBeaver can authenticate with the application database role.
2. **Given** an external client without SSH, **When** it connects to the server's public address on
   port 55437, **Then** the connection is refused.
3. **Given** another PostgreSQL installation on the host, **When** this stack starts, **Then** it
   uses its own container, network, volume, database, and unique host port without collision.

---

### User Story 3 - Use Hardened Authentication (Priority: P3)

As the investor, I can sign in and manage my portfolio with secure sessions while public account
creation and weak production defaults are unavailable.

**Why this priority**: The application contains private financial information and is internet
reachable through its web endpoint.

**Independent Test**: Exercise registration, login, logout, password update, invalid credentials,
rate limiting, session-cookie attributes, expired sessions, and missing production secrets.

**Acceptance Scenarios**:

1. **Given** production starts without required secrets, **When** configuration is validated,
   **Then** startup fails before serving requests.
2. **Given** public registration is disabled, **When** an unauthenticated client attempts to
   register, **Then** no account is created.
3. **Given** valid credentials, **When** login succeeds, **Then** the session is inaccessible to
   client scripts and transported securely in production.
4. **Given** repeated failed logins, **When** the configured threshold is reached, **Then** further
   attempts are temporarily limited without revealing whether the username exists.

---

### User Story 4 - Back Up, Deploy, and Roll Back (Priority: P4)

As the owner, I can deploy schema changes, make verified daily backups, test restoration, and return
to the previous release if cutover checks fail.

**Why this priority**: Safe operation continues after the first successful migration.

**Independent Test**: Produce a backup, restore it into an empty database, deploy a versioned
migration, run smoke checks, and perform the documented rollback rehearsal.

**Acceptance Scenarios**:

1. **Given** a running production database, **When** the scheduled backup completes, **Then** a
   dated protected artifact and success status are available.
2. **Given** a backup artifact, **When** restoration is tested, **Then** the restored database passes
   the reconciliation suite.
3. **Given** a migration or smoke-test failure, **When** rollback is initiated, **Then** the prior
   application and data state are restored without destructive synchronization.

### Edge Cases

- Migration can be rerun into a clean target without generating duplicate records.
- Orphaned legacy transactions or settings block cutover and identify their source identifiers.
- Decimal conversion rejects values that exceed declared precision instead of truncating silently.
- Interrupted imports leave the target identifiable as incomplete and safe to discard.
- Existing password hashes remain usable only through a controlled compatibility upgrade path.
- Backup failure, disk exhaustion, unhealthy database, or unavailable SSH is visible to the owner.
- A host port collision fails with an actionable message rather than selecting a random port.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The production data store MUST be PostgreSQL and MUST use a dedicated container,
  network, volume, database, and least-privilege application role.
- **FR-002**: The database host binding MUST default to `127.0.0.1:55437`.
- **FR-003**: Administrative remote access MUST be possible through an SSH tunnel and MUST NOT
  require a public database listener.
- **FR-004**: Financial amounts, prices, quantities, and rates MUST preserve declared decimal
  precision during migration and normal operation.
- **FR-005**: A protected SQLite backup MUST be created and verified before migration begins.
- **FR-006**: Migration MUST preserve stable identifiers, ownership, timestamps, notes, settings,
  transaction meaning, and authentication continuity.
- **FR-007**: Migration MUST create historical USD capital flows for legacy BUY records according
  to the approved calculation specification.
- **FR-008**: Reconciliation MUST compare row counts, ownership, settings, event totals, BUY totals,
  commissions, dividends, open quantities, and representative dashboard values.
- **FR-009**: Any reconciliation failure MUST block production cutover.
- **FR-010**: Production schema changes MUST use versioned migrations; destructive schema
  synchronization flags MUST be unavailable in the production startup path.
- **FR-011**: The application and database service MUST bind to loopback interfaces behind their
  approved proxy or tunnel boundaries.
- **FR-012**: Production secrets MUST be required environment inputs with no usable source-code
  fallback.
- **FR-013**: Passwords MUST be stored with a memory-hard password hash and existing users MUST
  have a safe upgrade path.
- **FR-014**: Production session cookies MUST be HttpOnly and Secure and MUST use an explicit
  cross-site policy.
- **FR-015**: Public registration MUST be disabled by default.
- **FR-016**: Login attempts MUST be rate limited and authentication failures MUST avoid account
  enumeration.
- **FR-017**: Daily database backups MUST be retained according to documented rotation rules and
  protected as sensitive financial data.
- **FR-018**: Restoration MUST be tested against an empty target and verified with reconciliation.
- **FR-019**: Deployment MUST include health, authentication, migration, calculation, desktop, and
  mobile smoke checks.
- **FR-020**: A documented rollback MUST retain the pre-migration SQLite backup and previous
  application release until cutover is accepted.
- **FR-021**: The owner MUST receive the exact DBeaver SSH-tunnel parameters without exposing any
  secret in tracked documentation.

### Key Entities

- **Database Role**: A least-privilege identity for application access or administration.
- **Migration Run**: A uniquely identified attempt with source backup, start/end time, outcome, and
  reconciliation report.
- **Reconciliation Check**: A named comparison with source value, target value, tolerance, and
  pass/fail status.
- **Backup Artifact**: A dated protected database snapshot with integrity metadata and restore-test
  status.
- **Session**: An authenticated browser relationship with issue time, expiry, and revocation state.
- **Security Event**: A privacy-preserving login, rate-limit, startup, or administrative outcome.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Production migration reconciles 100% of required record counts and financial totals
  before cutover.
- **SC-002**: Representative pre- and post-migration dashboard monetary values differ by no more
  than the displayed cent and quantities by no more than six decimal places.
- **SC-003**: DBeaver connects successfully through SSH while 100% of tested direct public database
  connections are refused.
- **SC-004**: Production startup fails on every test that omits a required secret.
- **SC-005**: Every scheduled backup produces a verifiable artifact, and a sampled backup restores
  successfully into an empty target.
- **SC-006**: The documented rollback rehearsal restores a working prior release and data source in
  under 15 minutes.
- **SC-007**: Public registration attempts create zero accounts when registration is disabled.

## Assumptions

- The owner has SSH access to the host and DBeaver supports standard SSH tunneling.
- Port 55437 is reserved for this application after a pre-deployment collision check.
- The current SQLite file remains read-only during final migration and is retained until acceptance.
- Password and secret rotation will occur immediately after successful production cutover.
- Backups remain on owner-controlled storage; off-host replication can be added separately.
