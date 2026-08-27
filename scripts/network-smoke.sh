#!/bin/sh
# Keep LF line endings: this script runs in an Alpine/POSIX container.
set -eu

POSTGRES_HOST_PORT="${POSTGRES_HOST_PORT:-55437}"
APP_HOST_BIND_IP="${APP_HOST_BIND_IP:-127.0.0.1}"
APP_HOST_PORT="${APP_HOST_PORT:-7505}"

command -v nc >/dev/null 2>&1 || {
  echo "network smoke requires nc" >&2
  exit 1
}

if ! nc -z -w 3 127.0.0.1 "$POSTGRES_HOST_PORT"; then
  echo "local PostgreSQL port 127.0.0.1:$POSTGRES_HOST_PORT is not reachable" >&2
  exit 1
fi

if ! nc -z -w 3 "$APP_HOST_BIND_IP" "$APP_HOST_PORT"; then
  echo "application port $APP_HOST_BIND_IP:$APP_HOST_PORT is not reachable" >&2
  exit 1
fi

if command -v ss >/dev/null 2>&1; then
  if ss -lnt | awk '{print $4}' | grep -Eq "(^0\\.0\\.0\\.0|^\\[?::\\]?):${POSTGRES_HOST_PORT}$"; then
    echo "PostgreSQL is listening on a public wildcard address" >&2
    exit 1
  fi
fi

if [ -n "${PUBLIC_SERVER_IP:-}" ]; then
  case "$PUBLIC_SERVER_IP" in
    127.*|::1|localhost)
      echo "PUBLIC_SERVER_IP must be the host's non-loopback address" >&2
      exit 1
      ;;
  esac
  if nc -z -w 3 "$PUBLIC_SERVER_IP" "$POSTGRES_HOST_PORT"; then
    echo "public PostgreSQL refusal check failed: $PUBLIC_SERVER_IP:$POSTGRES_HOST_PORT accepted a connection" >&2
    exit 1
  fi
  echo "public PostgreSQL refusal check passed"
else
  echo "PUBLIC_SERVER_IP is unset; public refusal probe was not executed" >&2
  exit 1
fi

echo "application bind and loopback PostgreSQL checks passed"
