#!/usr/bin/env bash
# Start or update Little Moments ON THE SERVER, using images already copied over by
# scripts/release.sh (which also runs this script for you).
#   bash /opt/littlemoments/scripts/deploy.sh
#
# Steps: back up the database (if it is running) → start Postgres/Redis → apply migrations →
#        start API and web → check https://PUBLIC_IP/api/v1/health.
# It never deletes volumes, so data survives every deploy.
set -euo pipefail

APP_DIR=/opt/littlemoments
cd "$APP_DIR"

ENV_FILE=.env.production
COMPOSE=(docker compose -f docker-compose.prod.yml --env-file "$ENV_FILE")

if [[ ! -f "$ENV_FILE" ]]; then
  echo "Missing $APP_DIR/$ENV_FILE. Create it from .env.production.example (docs/DEPLOY.md step 7)." >&2
  exit 1
fi
chmod 600 "$ENV_FILE"

# shellcheck disable=SC1090
set -a; . "./$ENV_FILE"; set +a

for image in little-moments-api little-moments-migrate little-moments-web; do
  docker image inspect "$image:latest" >/dev/null 2>&1 \
    || { echo "Image $image:latest is missing. Run scripts/release.sh on your Mac." >&2; exit 1; }
done

echo "==> Backing up the database before deploying"
if "${COMPOSE[@]}" ps --status running --services 2>/dev/null | grep -qx postgres; then
  bash "$APP_DIR/scripts/backup-db.sh"
else
  echo "    Postgres is not running yet; nothing to back up."
fi

echo "==> Starting Postgres and Redis"
"${COMPOSE[@]}" up -d --wait postgres redis

echo "==> Applying database migrations"
"${COMPOSE[@]}" --profile tools run --rm migrate

echo "==> Starting the API and web gateway on the new images"
# --force-recreate: the images keep the same tag (latest), so always replace the containers;
# otherwise Compose can keep running the previous image. Data lives in volumes and is kept.
"${COMPOSE[@]}" up -d --remove-orphans --force-recreate api web

echo "==> Waiting for https://${PUBLIC_IP} (the first certificate can take a minute)"
for _ in $(seq 1 40); do
  if curl -fsS --max-time 5 "https://${PUBLIC_IP}/api/v1/health" >/dev/null 2>&1; then
    echo "    https://${PUBLIC_IP} is up and healthy."
    "${COMPOSE[@]}" ps
    docker image prune -f >/dev/null
    exit 0
  fi
  sleep 5
done

echo "The site did not report healthy within ~3 minutes. Status and recent logs:" >&2
"${COMPOSE[@]}" ps >&2
"${COMPOSE[@]}" logs --tail=40 api >&2
"${COMPOSE[@]}" logs --tail=40 web >&2
exit 1
