#!/usr/bin/env bash
set -euo pipefail

usage() {
  echo "Usage: bash scripts/verify_rollback.sh <up.sql> <down.sql>"
  echo "Env: PG_MIGRATION_SKILL_ADMIN_URL (default postgres://postgres@127.0.0.1:5432/postgres)"
  echo "     PG_MIGRATION_SKILL_TEST_DB (optional explicit temp database name)"
}

if [ "$#" -ne 2 ]; then
  usage >&2
  exit 2
fi

UP="$1"
DOWN="$2"

[ -f "$UP" ] || { echo "ERROR: up migration not found: $UP" >&2; exit 2; }
[ -f "$DOWN" ] || { echo "ERROR: down migration not found: $DOWN" >&2; exit 2; }
command -v psql >/dev/null 2>&1 || { echo "ERROR: psql not found on PATH. Install PostgreSQL client tools first." >&2; exit 2; }

ADMIN_URL="${PG_MIGRATION_SKILL_ADMIN_URL:-postgres://postgres@127.0.0.1:5432/postgres}"
case "$ADMIN_URL" in
  postgres://*|postgresql://*) ;;
  *) echo "ERROR: PG_MIGRATION_SKILL_ADMIN_URL must start with postgres:// or postgresql://" >&2; exit 2 ;;
esac
case "$ADMIN_URL" in
  *\?*|*\#*) echo "ERROR: query strings and fragments are not supported in PG_MIGRATION_SKILL_ADMIN_URL" >&2; exit 2 ;;
esac

# Only allow local hosts. This script is for ephemeral local verification only.
REST="${ADMIN_URL#*://}"
AUTHORITY="${REST%%/*}"
HOSTPORT="${AUTHORITY##*@}"
if [[ "$HOSTPORT" == \[* ]]; then
  HOST="${HOSTPORT#\[}"
  HOST="${HOST%%\]*}"
else
  HOST="${HOSTPORT%%:*}"
fi
case "$HOST" in
  localhost|127.0.0.1|::1) ;;
  *) echo "REFUSING: host '$HOST' is not local. verify_rollback.sh only runs against localhost/127.0.0.1/::1." >&2; exit 2 ;;
esac

if [[ "$REST" == */* ]]; then
  BASE_URL="${ADMIN_URL%/*}"
else
  BASE_URL="$ADMIN_URL"
fi

DB_NAME="${PG_MIGRATION_SKILL_TEST_DB:-pg_migration_skill_verify_$$_$(date +%s)}"
if ! [[ "$DB_NAME" =~ ^[A-Za-z_][A-Za-z0-9_]{0,62}$ ]]; then
  echo "ERROR: PG_MIGRATION_SKILL_TEST_DB must be a simple identifier (letters, digits, underscore; max 63 chars)." >&2
  exit 2
fi
TEST_URL="${BASE_URL}/${DB_NAME}"

cleanup() {
  psql "$ADMIN_URL" --no-psqlrc --quiet -v ON_ERROR_STOP=1 \
    -c "DROP DATABASE IF EXISTS \"${DB_NAME}\" WITH (FORCE);" >/dev/null 2>&1 || true
}
on_error() {
  echo "FAIL: rollback verification failed (up -> down -> up). Cleaning up temporary database." >&2
}
trap cleanup EXIT
trap on_error ERR

echo "[1/4] Creating ephemeral local database: ${DB_NAME}"
psql "$ADMIN_URL" --no-psqlrc --quiet -v ON_ERROR_STOP=1 \
  -c "CREATE DATABASE \"${DB_NAME}\";" >/dev/null

run_sql() {
  local label="$1"
  local file="$2"
  echo "[verify] ${label}: ${file}"
  PGAPPNAME=pg-migration-skill-verify-rollback \
    psql "$TEST_URL" --no-psqlrc --quiet -v ON_ERROR_STOP=1 -f "$file" >/dev/null
}

run_sql "up (apply)" "$UP"
run_sql "down (rollback)" "$DOWN"
run_sql "up (re-apply)" "$UP"

echo "[4/4] Dropping ephemeral database"
echo "PASS: rollback verified (up -> down -> up) on local ephemeral database."
