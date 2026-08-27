# Research: Auditable Market Data Hydration

## Decision 1: Persist validated observations before calculation

**Decision**: Use sync-on-read. After authentication and source-event discovery, refresh missing or
out-of-date daily histories into the observation tables, then run the existing calculation from
the database.

**Rationale**: The calculation remains reproducible and can operate from retained data during a
temporary upstream outage. The first read repairs an empty production observation store without a
separate scheduler, while subsequent same-day reads are database-only.

**Alternatives considered**:

- Calculate directly from live responses: rejected because outputs would not be reproducible or
  auditable and a provider outage would remove all continuity.
- Run only a scheduled refresh job: rejected for this release because it adds deployment and
  monitoring machinery and leaves newly introduced symbols unusable until the next run.
- Store manually entered current prices: rejected because it shifts an avoidable recurring burden
  to the user and cannot support adjusted benchmark histories.

## Decision 2: Use the provider's daily chart interface through its class API

**Decision**: Use a server-only `YahooFinance` instance with bounded queue concurrency and the
daily `chart` interface. Map `close` to real-portfolio raw close and `adjclose` to benchmark
adjusted close. Map `TRY=X` daily close to USD/TRY.

**Rationale**: The installed package's own guidance identifies `chart` as the interface for dated
history with adjusted values and uses a default browser-compatible User-Agent. A production probe
returned daily BALI, SPYI, and USD/TRY data through this class interface. Network errors, missing
symbols, and schema validation failures remain expected operating conditions.

**Alternatives considered**:

- Keep the deprecated `historical()` wrapper: rejected because it discards the explicit adjusted
  close mapping needed by pure benchmarks and the installed package recommends `chart`.
- Call an undocumented HTTP URL directly: rejected because the installed typed client already
  handles headers, queueing, response validation, and evolving response shape.
- Add a second provider now: deferred; the explicit unavailable-data contract is safer than an
  unreviewed cross-provider substitution.

## Decision 3: Refresh the complete relevant range once per current valuation day

**Decision**: For a current-date valuation, refresh each required symbol and USD/TRY at most once
per UTC day, replacing same-source rows by unique date key. For a historical valuation, hydrate
when retained coverage is absent or unusable. The provider end date is the calendar day after
`asOf` because chart ranges treat the end as exclusive.

**Rationale**: Adjusted historical closes can change when a new distribution or split is applied,
so merely appending the latest day can leave a benchmark history internally inconsistent. A full
range at the current production scale is small, while the daily fetched timestamp prevents
repeated requests.

**Alternatives considered**:

- Append only new days: rejected because prior adjusted values can change.
- Refresh on every API request: rejected because it increases latency and rate-limit exposure
  without improving daily-close accuracy.
- Add a persisted refresh-run table: deferred because the observation `fetchedAt` maximum already
  provides the needed once-per-day state at this scale.

## Decision 4: Use conflict-safe batch upserts

**Decision**: Write validated observations in bounded PostgreSQL batches using the existing unique
keys `(symbol, marketDate, source)` and `(pair, marketDate, source)` with conflict updates.

**Rationale**: Batch upserts are fast enough for several thousand daily rows, update historical
adjusted values, and leave one row under concurrent requests. Writes begin only after a complete
provider response has been validated, so a failed fetch cannot remove existing data.

**Alternatives considered**:

- Delete then insert: rejected because concurrent refreshes create avoidable gaps/conflicts and a
  failure between operations risks losing continuity.
- One ORM upsert round-trip per row: rejected because thousands of round-trips threaten the first
  load performance target.
- Ignore conflicts: rejected because adjusted values must be replaceable.

## Decision 5: Treat refresh failure as metadata, not a destructive exception

**Decision**: The synchronizer returns per-symbol/per-pair failures and preserves stored rows.
Calculation proceeds when retained observations satisfy the declared selection rules. If a
required observation remains missing, a typed unavailable-observation error becomes a 422 response
with structured quality issues and a specific Turkish message.

**Rationale**: A transient provider failure must not invalidate usable retained data, and missing
data must never create a fabricated financial value. Structured issues allow the current UI to
explain the affected instrument/date instead of displaying only a generic error.

**Alternatives considered**:

- Abort immediately on any refresh failure: rejected because it discards the value of retained
  observations.
- Extend the permitted staleness window silently: rejected because it changes financial meaning
  and hides the effective date.
- Substitute trade price or cost basis: forbidden by the feature specification and constitution.

## Decision 6: Restore benchmarks in both the importer and a production backfill

**Decision**: Add one pure normalization function for legacy benchmark settings. The SQLite
importer uses it for all future imports, reconciliation includes the derived definitions, and a
versioned idempotent data migration backfills already-imported production users.

**Rationale**: A migration alone runs before an import into a new empty database and therefore
cannot restore rows that do not exist yet. Updating only the importer would not repair the current
production database. Both paths must share the same normalization rules and unique constraints.

**Alternatives considered**:

- Execute one-off production SQL: rejected because it is not reproducible or covered by future
  restore/import tests.
- Keep reading legacy settings at runtime: rejected because it preserves two competing benchmark
  configuration models and bypasses the typed repository.

## Decision 7: Keep Route Handlers dynamic and server-only

**Decision**: Invoke refresh from the authenticated portfolio and timeseries Route Handlers via a
server-only service. Do not add Next.js response caching or client-side provider calls.

**Rationale**: The bundled Next.js 16 documentation states Route Handlers are dynamic and uncached
by default and that request, database, and network access are runtime operations. PostgreSQL is the
durable same-day cache and audit record; a second framework cache could return data from before a
successful refresh or cross user-specific boundaries.

**Alternatives considered**:

- `force-static` or `use cache`: rejected for authenticated, user-specific financial responses.
- Client-side retrieval: rejected because provider behavior belongs on the server and would expose
  integration details while creating CORS/cookie reliability issues.

## Decision 8: Preserve current financial methodology

**Decision**: The feature changes observation availability and legacy benchmark restoration only.
It does not copy real DRIP/cash dividends into alternatives, change commission treatment, require
TRY input, or loosen the ten-day permitted valuation-distance rule.

**Rationale**: These behaviors were previously approved, specified, and covered by deterministic
tests. Changing them while repairing data hydration would obscure the root cause and alter the
meaning of historical comparisons.

**Alternatives considered**:

- Increase the fallback distance to make the error disappear: rejected as a symptom fix.
- Reintroduce DRIP-matched benchmarks: rejected because benchmark distribution history is already
  represented by adjusted closes.

## Decision 9: Remove invented values from legacy lookup routes

**Decision**: Route the existing authenticated price and exchange-rate lookups through the same
validated provider and retained observation boundary. Remove the hard-coded monthly USD/TRY table
and any current-price fallback that can label an invented value as usable data.

**Rationale**: These routes support the event-entry experience and therefore affect the same
financial record. Returning a guessed rate would contradict the constitution even if the main
dashboard calculation itself were strict.

**Alternatives considered**:

- Leave the older routes unchanged: rejected because two data-quality policies would coexist and
  a guessed rate could enter a source event.
- Keep approximate values with a warning: rejected because the user requested automatic accurate
  conversion and the governing rules prohibit invented required observations.
