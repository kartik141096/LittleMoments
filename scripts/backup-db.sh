#!/usr/bin/env bash
# Back up the production database: a compressed pg_dump kept on the server (last 14)
# and, when BACKUP_S3_BUCKET is set, copied to S3 under backups/db/.
# Run nightly from cron (see docs/DEPLOY.md) and automatically by scripts/deploy.sh.
#
# Restore (stops nothing; replaces the database contents):
#   docker compose -f docker-compose.prod.yml --env-file .env.production exec -T postgres \
#     pg_restore -U moments -d little_moments --clean --if-exists < /var/backups/littlemoments/<file>.dump
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

ENV_FILE=.env.production
COMPOSE=(docker compose -f docker-compose.prod.yml --env-file "$ENV_FILE")
BACKUP_DIR=/var/backups/littlemoments
KEEP=14

# shellcheck disable=SC1090
set -a; . "./$ENV_FILE"; set +a

sudo mkdir -p "$BACKUP_DIR"
sudo chown "$(id -u):$(id -g)" "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
FILE="$BACKUP_DIR/little_moments-$STAMP.dump"

# Custom format (-Fc) is compressed and restores with pg_restore.
"${COMPOSE[@]}" exec -T postgres pg_dump -U moments -d little_moments -Fc > "$FILE.partial"
mv "$FILE.partial" "$FILE"
chmod 600 "$FILE"
echo "    Saved $FILE ($(du -h "$FILE" | cut -f1))"

# Keep the newest $KEEP local copies.
ls -1t "$BACKUP_DIR"/little_moments-*.dump 2>/dev/null | tail -n +$((KEEP + 1)) | xargs -r rm -f

if [[ -n "${BACKUP_S3_BUCKET:-}" ]]; then
  # Static keys if configured; otherwise the AWS CLI uses the EC2 instance role.
  CREDS=()
  if [[ -n "${S3_ACCESS_KEY_ID:-}" ]]; then
    CREDS=(-e AWS_ACCESS_KEY_ID="$S3_ACCESS_KEY_ID" -e AWS_SECRET_ACCESS_KEY="$S3_SECRET_ACCESS_KEY")
  fi
  docker run --rm "${CREDS[@]}" \
    -e AWS_DEFAULT_REGION="$S3_REGION" \
    -v "$BACKUP_DIR:/backup:ro" \
    amazon/aws-cli s3 cp "/backup/$(basename "$FILE")" "s3://$BACKUP_S3_BUCKET/backups/db/$(basename "$FILE")" \
      --only-show-errors
  echo "    Copied to s3://$BACKUP_S3_BUCKET/backups/db/"
else
  echo "    BACKUP_S3_BUCKET is empty: backup kept on this server only." >&2
fi
