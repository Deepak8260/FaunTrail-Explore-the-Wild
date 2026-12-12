#!/usr/bin/env bash
# Verifies database/schema.sql produces the same schema as running the migrations.
# Requires the local Postgres container to be running and migrated.
set -euo pipefail
cd "$(dirname "$0")/.."
set -a; . ./.env; set +a
PSQL="docker exec -i fauntrail-postgres psql -U $POSTGRES_USER -v ON_ERROR_STOP=1 -q"
DUMP="docker exec fauntrail-postgres pg_dump -U $POSTGRES_USER --schema-only --no-owner"

$PSQL -d postgres -c "DROP DATABASE IF EXISTS schema_check" -c "CREATE DATABASE schema_check"
trap '$PSQL -d postgres -c "DROP DATABASE IF EXISTS schema_check" >/dev/null' EXIT
$PSQL -d schema_check < database/schema.sql

norm() { grep -vE '^(--|SET |SELECT pg_catalog|\\(un)?restrict)' | grep -v '^$' | sed '/schema_migrations/,/;/d'; }
$DUMP -d "$POSTGRES_DB" | norm > /tmp/fauntrail_migrated.sql
$DUMP -d schema_check   | norm > /tmp/fauntrail_schema.sql
if diff -q /tmp/fauntrail_migrated.sql /tmp/fauntrail_schema.sql >/dev/null; then
  echo "OK: schema.sql matches the migrated database"
else
  echo "MISMATCH between schema.sql and migrations:"; diff /tmp/fauntrail_migrated.sql /tmp/fauntrail_schema.sql | head -30; exit 1
fi
