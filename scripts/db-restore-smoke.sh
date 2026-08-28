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

# Prisma accepts a `schema` URL parameter that libpq clients such as psql and
# pg_restore reject. Preserve every other connection parameter while removing
# only Prisma's parameter for commands that use libpq directly.
libpq_url() {
  printf '%s\n' "$1" | sed -E \
    -e 's/([?&])schema=[^&]*&/\1/' \
    -e 's/([?&])schema=[^&]*$//' \
    -e 's/\?&/?/'
}

restore_libpq_url="$(libpq_url "$RESTORE_DATABASE_URL")"
source_libpq_url="$(libpq_url "$SOURCE_DATABASE_URL")"

dump_dir="$(CDPATH= cd "$(dirname "$dump_path")" && pwd -P)"
dump_name="$(basename "$dump_path")"
(CDPATH= cd "$dump_dir" && sha256sum -c "${dump_name}.sha256") >/dev/null
pg_restore --list "$dump_path" >/dev/null

table_count="$(psql "$restore_libpq_url" -v ON_ERROR_STOP=1 -Atc \
  "select count(*) from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE'")"
if [ "$table_count" -ne 0 ]; then
  echo "Restore target is not empty; refusing to overwrite it" >&2
  exit 3
fi

pg_restore \
  --exit-on-error \
  --no-owner \
  --no-privileges \
  --dbname="$restore_libpq_url" \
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

failed_migrations="$(psql "$restore_libpq_url" -v ON_ERROR_STOP=1 -Atc \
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
    applied="$(psql "$restore_libpq_url" -v ON_ERROR_STOP=1 -Atc \
      "select count(*) from \"_prisma_migrations\" where migration_name = '$migration_name' and finished_at is not null")"
    if [ "$applied" -ne 1 ]; then
      echo "Committed migration is not applied: ${migration_name}" >&2
      exit 4
    fi
  done
fi

fingerprint_path="${FINGERPRINT_SQL_PATH:-${app_dir}/scripts/db-fingerprint.sql}"
source_fingerprint="$(psql "$source_libpq_url" -v ON_ERROR_STOP=1 -Atf "$fingerprint_path")"
restore_fingerprint="$(psql "$restore_libpq_url" -v ON_ERROR_STOP=1 -Atf "$fingerprint_path")"
if [ "$source_fingerprint" != "$restore_fingerprint" ]; then
  echo "Restored retained-data fingerprint does not match the source database" >&2
  exit 5
fi

printf 'RESTORE_STATUS=VERIFIED\n'
printf 'RESTORE_FINGERPRINT=%s\n' "$restore_fingerprint"
