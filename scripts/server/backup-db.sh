#!/usr/bin/env bash
# Back up the database ON THE SERVER. Runs nightly at 02:00 IST (cron, set up by setup-server.sh)
# and before every deploy.
#   - keeps the newest 7 dumps on the server in /var/backups/littlemoments
#   - copies each dump to s3://<S3_BUCKET>/backups/db/daily/   (S3 lifecycle keeps 30 days)
#   - on the 1st of the month also to  backups/db/monthly/     (S3 lifecycle keeps 365 days)
#
# Restore a dump (replaces the database contents; take a fresh backup first):
#   cd /opt/littlemoments
#   docker compose -f docker-compose.prod.yml --env-file .env.production exec -T postgres \
#     pg_restore -U moments -d little_moments --clean --if-exists < /var/backups/littlemoments/<file>.dump
set -euo pipefail

APP_DIR=/opt/littlemoments
cd "$APP_DIR"

ENV_FILE=.env.production
COMPOSE=(docker compose -f docker-compose.prod.yml --env-file "$ENV_FILE")
BACKUP_DIR=/var/backups/littlemoments
KEEP_LOCAL=7

# shellcheck disable=SC1090
set -a; . "./$ENV_FILE"; set +a

STAMP="$(date +%Y-%m-%d_%H%M%S)"
NAME="little_moments-$STAMP.dump"
FILE="$BACKUP_DIR/$NAME"

echo "[$(date)] Backing up the database"
# Custom format (-Fc) is compressed and restores with pg_restore.
"${COMPOSE[@]}" exec -T postgres pg_dump -U moments -d little_moments -Fc > "$FILE.partial"
mv "$FILE.partial" "$FILE"
chmod 600 "$FILE"
echo "    Saved $FILE ($(du -h "$FILE" | cut -f1))"

# Keep only the newest $KEEP_LOCAL dumps on the server (S3 keeps the long history).
ls -1t "$BACKUP_DIR"/little_moments-*.dump 2>/dev/null | tail -n +$((KEEP_LOCAL + 1)) | xargs -r rm -f

if [[ "${BACKUP_TO_S3:-true}" == "true" ]]; then
  s3_copy() {
    docker run --rm \
      -e AWS_ACCESS_KEY_ID="$S3_ACCESS_KEY_ID" \
      -e AWS_SECRET_ACCESS_KEY="$S3_SECRET_ACCESS_KEY" \
      -e AWS_DEFAULT_REGION="$S3_REGION" \
      -v "$BACKUP_DIR:/backup:ro" \
      amazon/aws-cli s3 cp "/backup/$NAME" "s3://$S3_BUCKET/backups/db/$1/$NAME" --only-show-errors
  }
  s3_copy daily
  echo "    Copied to s3://$S3_BUCKET/backups/db/daily/"
  if [[ "$(date +%d)" == "01" ]]; then
    s3_copy monthly
    echo "    Copied to s3://$S3_BUCKET/backups/db/monthly/"
  fi
else
  echo "    BACKUP_TO_S3 is not true: this backup is on the server only." >&2
fi
