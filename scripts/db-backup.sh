#!/bin/sh
# Keep LF line endings: this script runs in an Alpine/POSIX container.
set -eu

umask 077

: "${DATABASE_URL:?DATABASE_URL is required}"
: "${BACKUP_DIR:?BACKUP_DIR is required}"

retention_days="${BACKUP_RETENTION_DAYS:-30}"
case "$retention_days" in
  ''|*[!0-9]*) echo "BACKUP_RETENTION_DAYS must be a nonnegative integer" >&2; exit 2 ;;
esac

mkdir -p "$BACKUP_DIR"
backup_dir="$(CDPATH= cd "$BACKUP_DIR" && pwd -P)"
if [ "$backup_dir" = "/" ]; then
  echo "Refusing to use the filesystem root as BACKUP_DIR" >&2
  exit 2
fi
chmod 700 "$backup_dir"

timestamp="${BACKUP_TIMESTAMP:-$(date -u +%Y%m%dT%H%M%SZ)}"
case "$timestamp" in
  [0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9]T[0-9][0-9][0-9][0-9][0-9][0-9]Z) ;;
  *) echo "BACKUP_TIMESTAMP must use YYYYMMDDTHHMMSSZ" >&2; exit 2 ;;
esac

basename="portfolio-${timestamp}.dump"
dump_path="${backup_dir}/${basename}"
checksum_path="${dump_path}.sha256"
dump_tmp="${dump_path}.tmp.$$"
checksum_tmp="${checksum_path}.tmp.$$"
completed=0

cleanup() {
  status=$?
  rm -f "$dump_tmp" "$checksum_tmp"
  if [ "$completed" -ne 1 ]; then
    rm -f "$dump_path" "$checksum_path"
  fi
  exit "$status"
}
trap cleanup EXIT HUP INT TERM

if [ -e "$dump_path" ] || [ -e "$checksum_path" ]; then
  echo "Backup artifact already exists for ${timestamp}" >&2
  exit 3
fi

pg_dump \
  --dbname="$DATABASE_URL" \
  --format=custom \
  --compress=6 \
  --no-owner \
  --no-privileges \
  --file="$dump_tmp"
pg_restore --list "$dump_tmp" >/dev/null

mv "$dump_tmp" "$dump_path"
digest="$(sha256sum "$dump_path" | awk '{print $1}')"
printf '%s  %s\n' "$digest" "$basename" >"$checksum_tmp"
mv "$checksum_tmp" "$checksum_path"
chmod 600 "$dump_path" "$checksum_path"

find "$backup_dir" -type f \
  \( -name 'portfolio-*.dump' -o -name 'portfolio-*.dump.sha256' \) \
  -mtime "+${retention_days}" -exec rm -f {} +

completed=1
trap - EXIT HUP INT TERM
printf 'BACKUP_STATUS=SUCCESS\n'
printf 'BACKUP_DUMP=%s\n' "$dump_path"
printf 'BACKUP_CHECKSUM=%s\n' "$checksum_path"
