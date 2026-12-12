#!/usr/bin/env bash
# Creates local .env files from the examples with freshly generated random credentials.
# Safe to rerun: existing .env files are never overwritten.
set -euo pipefail
cd "$(dirname "$0")/.."

rand() { openssl rand -hex 16; }

if [ -f .env ]; then
  echo ".env already exists - leaving it unchanged"
else
  DBPW=$(rand); AK="local$(rand | cut -c1-12)"; SK=$(rand)
  sed -e "s|change-me-local-db-password|$DBPW|" \
      -e "s|change-me-local-access-key|$AK|" \
      -e "s|change-me-local-secret-key-min-8|$SK|" .env.example > .env
  echo "Created .env"
fi

if [ -f backend/.env ]; then
  echo "backend/.env already exists - leaving it unchanged"
else
  get() { grep "^$1=" .env | cut -d= -f2-; }
  sed -e "s|change-me-local-db-password|$(get POSTGRES_PASSWORD)|" \
      -e "s|change-me-local-access-key|$(get STORAGE_ACCESS_KEY_ID)|" \
      -e "s|change-me-local-secret-key-min-8|$(get STORAGE_SECRET_ACCESS_KEY)|" \
      -e "s|change-me-jwt-access-secret|$(rand)$(rand)|" backend/.env.example > backend/.env
  echo "Created backend/.env"
fi
