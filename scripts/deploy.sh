#!/usr/bin/env bash
# Deploy or update Little Moments on the production server.
# Run from anywhere on the server:  bash /opt/littlemoments/scripts/deploy.sh
# Options:  --no-pull   deploy the code as it is now, without `git pull`
#
# Steps: back up the database (if it is running) → pull code → build images →
#        start Postgres/Redis → apply migrations → start API and web → check health.
# It never deletes volumes, so data survives every deploy.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

ENV_FILE=.env.production
COMPOSE=(docker compose -f docker-compose.prod.yml --env-file "$ENV_FILE")

if [[ ! -f "$ENV_FILE" ]]; then
  echo "Missing $ROOT/$ENV_FILE. Copy .env.production.example and fill it in (see docs/DEPLOY.md)." >&2
  exit 1
fi
chmod 600 "$ENV_FILE"

# shellcheck disable=SC1090
set -a; . "./$ENV_FILE"; set +a

echo "==> Backing up the database before deploying"
if "${COMPOSE[@]}" ps --status running --services 2>/dev/null | grep -qx postgres; then
  bash "$ROOT/scripts/backup-db.sh"
else
  echo "    Postgres is not running yet; nothing to back up."
fi

if [[ "${1:-}" != "--no-pull" ]]; then
  echo "==> Pulling the latest code"
  git pull --ff-only
fi

echo "==> Building images (the first build can take 10+ minutes)"
"${COMPOSE[@]}" --profile tools build

echo "==> Starting Postgres and Redis"
"${COMPOSE[@]}" up -d --wait postgres redis

echo "==> Applying database migrations"
"${COMPOSE[@]}" --profile tools run --rm migrate

echo "==> Starting the API and web gateway"
"${COMPOSE[@]}" up -d --remove-orphans api web

echo "==> Waiting for the API to report healthy"
for _ in $(seq 1 30); do
  if curl -fsS --max-time 5 "https://${DOMAIN}/api/v1/health" >/dev/null 2>&1; then
    echo "    https://${DOMAIN} is up."
    "${COMPOSE[@]}" ps
    docker image prune -f >/dev/null
    exit 0
  fi
  sleep 5
done

echo "The site did not report healthy within 2.5 minutes. Recent logs:" >&2
"${COMPOSE[@]}" ps >&2
"${COMPOSE[@]}" logs --tail=60 api web >&2
exit 1
