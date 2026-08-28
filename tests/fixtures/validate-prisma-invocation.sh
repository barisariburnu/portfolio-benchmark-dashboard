#!/bin/sh
set -eu

: "${EXPECTED_PRISMA_DATABASE_URL:?EXPECTED_PRISMA_DATABASE_URL is required}"
: "${PRISMA_INVOCATION_PATH:?PRISMA_INVOCATION_PATH is required}"

if [ "${DATABASE_URL:-}" != "$EXPECTED_PRISMA_DATABASE_URL" ]; then
  echo "Prisma DATABASE_URL was changed before migration deployment" >&2
  exit 21
fi
if [ "$#" -ne 4 ] \
  || [ "$1" != "migrate" ] \
  || [ "$2" != "deploy" ] \
  || [ "$3" != "--config=/app/prisma.runtime.config.mjs" ] \
  || [ "$4" != "--schema=/app/prisma/schema.prisma" ]; then
  echo "Unexpected Prisma migration arguments: $*" >&2
  exit 22
fi

printf '%s\n' "$*" >"$PRISMA_INVOCATION_PATH"
