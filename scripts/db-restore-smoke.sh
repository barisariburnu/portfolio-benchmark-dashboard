#!/bin/sh
# Keep LF line endings: this script runs in an Alpine/POSIX container.
set -eu

umask 077

: "${RESTORE_DATABASE_URL:?RESTORE_DATABASE_URL is required}"
: "${SOURCE_DATABASE_URL:?SOURCE_DATABASE_URL is required for reconciliation}"

if [ "$#" -ne 1 ]; then
  echo "Usage: db-restore-smoke.sh <custom-format-dump>" >&2
  exit 2
fi

dump_path="$1"
checksum_path="${dump_path}.sha256"
if [ ! -f "$dump_path" ] || [ ! -f "$checksum_path" ]; then
  echo "Dump and adjacent .sha256 file are required" >&2
  exit 2
fi
if [ "$RESTORE_DATABASE_URL" = "$SOURCE_DATABASE_URL" ]; then
  echo "RESTORE_DATABASE_URL must identify a separate empty database" >&2
  exit 2
fi

dump_dir="$(CDPATH= cd "$(dirname "$dump_path")" && pwd -P)"
dump_name="$(basename "$dump_path")"
(CDPATH= cd "$dump_dir" && sha256sum -c "${dump_name}.sha256") >/dev/null
pg_restore --list "$dump_path" >/dev/null

table_count="$(psql "$RESTORE_DATABASE_URL" -v ON_ERROR_STOP=1 -Atc \
  "select count(*) from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE'")"
if [ "$table_count" -ne 0 ]; then
  echo "Restore target is not empty; refusing to overwrite it" >&2
  exit 3
fi

pg_restore \
  --exit-on-error \
  --no-owner \
  --no-privileges \
  --dbname="$RESTORE_DATABASE_URL" \
  "$dump_path"

prisma_bin="${PRISMA_BIN:-prisma}"
app_dir="${APP_DIR:-/app}"
schema_path="${PRISMA_SCHEMA_PATH:-${app_dir}/prisma/schema.prisma}"
config_path="${PRISMA_CONFIG_PATH:-${app_dir}/prisma.runtime.config.mjs}"
(
  cd "$app_dir"
  DATABASE_URL="$RESTORE_DATABASE_URL" "$prisma_bin" migrate deploy \
    --config="$config_path" --schema="$schema_path"
)

failed_migrations="$(psql "$RESTORE_DATABASE_URL" -v ON_ERROR_STOP=1 -Atc \
  'select count(*) from "_prisma_migrations" where "finished_at" is null and "rolled_back_at" is null')"
if [ "$failed_migrations" -ne 0 ]; then
  echo "Restored database contains unfinished migrations" >&2
  exit 4
fi

migrations_dir="${MIGRATIONS_DIR:-${app_dir}/prisma/migrations}"
if [ -d "$migrations_dir" ]; then
  for migration_path in "$migrations_dir"/[0-9]*; do
    [ -d "$migration_path" ] || continue
    migration_name="$(basename "$migration_path")"
    applied="$(psql "$RESTORE_DATABASE_URL" -v ON_ERROR_STOP=1 -Atc \
      "select count(*) from \"_prisma_migrations\" where migration_name = '$migration_name' and finished_at is not null")"
    if [ "$applied" -ne 1 ]; then
      echo "Committed migration is not applied: ${migration_name}" >&2
      exit 4
    fi
  done
fi

fingerprint_sql="$(cat <<'SQL'
with
counts as (
  select
    (select count(*) from "User") as users,
    (select count(*) from "Setting") as settings,
    (select count(*) from "CapitalFlow") as flows,
    (select count(*) from "Trade") as trades,
    (select count(*) from "DividendEvent") as dividends,
    (select count(*) from "BenchmarkDefinition") as benchmarks,
    (select count(*) from "MarketObservation") as market_observations,
    (select count(*) from "FxObservation") as fx_observations
), totals as (
  select
    coalesce((select sum("amountUSD") from "CapitalFlow"), 0) as flow_usd,
    coalesce((select sum("commissionUSD") from "Trade"), 0) as commission_usd,
    coalesce((select sum("netUSD") from "DividendEvent"), 0) as dividend_net_usd,
    coalesce((select sum(coalesce("grossUSD", "netUSD")) from "DividendEvent"), 0) as dividend_gross_usd,
    coalesce((select sum(coalesce("withholdingUSD", 0)) from "DividendEvent"), 0) as withholding_usd
), open_quantities as (
  select md5(coalesce(string_agg("userId" || chr(31) || symbol || chr(31) || quantity::text, chr(30)
    order by "userId", symbol), '')) as digest
  from (
    select "userId", symbol, sum(quantity) as quantity
    from (
      select "userId", symbol, case when kind = 'BUY' then quantity else -quantity end as quantity
      from "Trade"
      union all
      select "userId", symbol, "reinvestedQuantity" as quantity
      from "DividendEvent" where kind = 'DRIP'
    ) events group by "userId", symbol
  ) positions
), benchmark_fingerprint as (
  select md5(coalesce(string_agg(
    id || chr(31) || "userId" || chr(31) || symbol || chr(31) || "displayName"
      || chr(31) || "sortOrder"::text || chr(31) || "methodologyVersion",
    chr(30) order by "userId", "sortOrder", symbol, id
  ), '')) as benchmark_digest
  from "BenchmarkDefinition"
), market_observation_fingerprint as (
  select md5(coalesce(string_agg(
    id || chr(31) || symbol || chr(31) || "marketDate"::text || chr(31) || source
      || chr(31) || coalesce("closeUSD"::text, '<NULL>')
      || chr(31) || coalesce("adjustedCloseUSD"::text, '<NULL>')
      || chr(31) || freshness::text
      || chr(31) || extract(epoch from "fetchedAt")::text,
    chr(30) order by symbol, "marketDate", source, id
  ), '')) as market_observation_digest
  from "MarketObservation"
), fx_observation_fingerprint as (
  select md5(coalesce(string_agg(
    id || chr(31) || pair || chr(31) || "marketDate"::text || chr(31) || source
      || chr(31) || rate::text || chr(31) || freshness::text
      || chr(31) || extract(epoch from "fetchedAt")::text,
    chr(30) order by pair, "marketDate", source, id
  ), '')) as fx_observation_digest
  from "FxObservation"
), orphans as (
  select
    (select count(*) from "Setting" s where not exists (select 1 from "User" u where u.id = s."userId"))
    + (select count(*) from "CapitalFlow" f where not exists (select 1 from "User" u where u.id = f."userId"))
    + (select count(*) from "Trade" t where not exists (select 1 from "User" u where u.id = t."userId"))
    + (select count(*) from "DividendEvent" d where not exists (select 1 from "User" u where u.id = d."userId"))
    + (select count(*) from "BenchmarkDefinition" b where not exists (select 1 from "User" u where u.id = b."userId")) as count
)
select concat_ws('|', counts.*, totals.*, open_quantities.digest,
  benchmark_fingerprint.benchmark_digest,
  market_observation_fingerprint.market_observation_digest,
  fx_observation_fingerprint.fx_observation_digest,
  orphans.count)
from counts, totals, open_quantities, benchmark_fingerprint,
  market_observation_fingerprint, fx_observation_fingerprint, orphans
SQL
)"

source_fingerprint="$(psql "$SOURCE_DATABASE_URL" -v ON_ERROR_STOP=1 -Atc "$fingerprint_sql")"
restore_fingerprint="$(psql "$RESTORE_DATABASE_URL" -v ON_ERROR_STOP=1 -Atc "$fingerprint_sql")"
if [ "$source_fingerprint" != "$restore_fingerprint" ]; then
  echo "Restored aggregate fingerprint does not match the source database" >&2
  exit 5
fi

printf 'RESTORE_STATUS=VERIFIED\n'
printf 'RESTORE_FINGERPRINT=%s\n' "$restore_fingerprint"
