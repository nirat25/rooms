#!/bin/sh
# Starts Rooms. Makes a login secret on first start and keeps it in the data volume.
set -eu

DATA_DIR="${ROOMS_DATA_DIR:-/data}"

if [ -z "${NEXTAUTH_SECRET:-}" ]; then
  SECRET_FILE="$DATA_DIR/nextauth-secret"
  if [ ! -s "$SECRET_FILE" ]; then
    umask 077
    node -e 'process.stdout.write(require("crypto").randomBytes(32).toString("base64"))' > "$SECRET_FILE"
    echo "rooms: made a new login secret in $SECRET_FILE"
  fi
  NEXTAUTH_SECRET="$(cat "$SECRET_FILE")"
  export NEXTAUTH_SECRET
fi

export NEXTAUTH_URL="${NEXTAUTH_URL:-http://localhost:3000}"

# Compose passes empty strings for options you did not set. Treat them as unset.
for name in OPENAI_BASE_URL OPENAI_API_KEY ANTHROPIC_API_KEY ROOMS_ALLOWED_EMAILS ROOMS_PUBLIC_SITE; do
  eval "value=\${$name:-}"
  if [ -z "$value" ]; then unset "$name"; fi
done

if [ -z "${DATABASE_URL:-}" ] && [ -z "${ROOMS_SQLITE_PATH:-}" ]; then
  echo "rooms: set DATABASE_URL (Postgres) or ROOMS_SQLITE_PATH. Use docker compose up to set it." >&2
  exit 1
fi

exec "$@"
