#!/bin/sh
# Keep LF line endings: this script runs in an Alpine/POSIX container.
set -eu

echo "Applying committed PostgreSQL migrations..."
prisma migrate deploy --config=./prisma.runtime.config.mjs --schema=./prisma/schema.prisma

echo "Starting portfolio application..."
exec su-exec nextjs node server.js
