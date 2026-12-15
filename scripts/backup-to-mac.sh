#!/usr/bin/env bash
# Copy everything in the S3 bucket (photos, videos, voice notes and the database backups)
# to THIS MAC, so a copy of your data exists outside AWS. Run it once a week:
#   bash scripts/backup-to-mac.sh
#
# Uses the READ-ONLY "littlemoments-mac-backup" IAM user from .env.release, so this Mac can
# never change or delete anything in the bucket. Only new or changed files are downloaded.
# Needs Docker Desktop running (it uses the official AWS CLI image; nothing to install).
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

[[ -f .env.release ]] || { echo "Missing .env.release (copy .env.release.example)." >&2; exit 1; }
# shellcheck disable=SC1091
set -a; . ./.env.release; set +a
: "${BACKUP_BUCKET:?Set BACKUP_BUCKET in .env.release}"
: "${BACKUP_AWS_ACCESS_KEY_ID:?Set BACKUP_AWS_ACCESS_KEY_ID in .env.release}"
: "${BACKUP_AWS_SECRET_ACCESS_KEY:?Set BACKUP_AWS_SECRET_ACCESS_KEY in .env.release}"
DEST="${BACKUP_DIR:-~/LittleMomentsBackup}"
DEST="${DEST/#\~/$HOME}"
mkdir -p "$DEST/s3"
chmod 700 "$DEST"

echo "==> Downloading new and changed files from s3://$BACKUP_BUCKET to $DEST/s3"
docker run --rm \
  -e AWS_ACCESS_KEY_ID="$BACKUP_AWS_ACCESS_KEY_ID" \
  -e AWS_SECRET_ACCESS_KEY="$BACKUP_AWS_SECRET_ACCESS_KEY" \
  -e AWS_DEFAULT_REGION="${BACKUP_REGION:-ap-south-1}" \
  -v "$DEST/s3:/backup" \
  amazon/aws-cli s3 sync "s3://$BACKUP_BUCKET" /backup --only-show-errors

date '+%Y-%m-%d %H:%M' > "$DEST/last-backup.txt"
echo "Done: $(du -sh "$DEST/s3" | cut -f1) in $DEST/s3"
echo "Newest database backup: $(ls -1t "$DEST"/s3/backups/db/daily/*.dump 2>/dev/null | head -1 || echo none yet)"
