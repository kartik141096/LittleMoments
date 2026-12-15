#!/usr/bin/env bash
# Build Little Moments ON THIS MAC and put it live on the Lightsail server.
#   bash scripts/release.sh              build, copy to the server, deploy
#   bash scripts/release.sh --no-deploy  build and copy only (first time, before .env.production exists)
#
# Why build here: the 1 GB server is too small to build the app, and building here keeps it cheap.
# Reads server details from .env.release (copy .env.release.example). Needs Docker Desktop running.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

if [[ ! -f .env.release ]]; then
  echo "Missing .env.release. Run: cp .env.release.example .env.release  and fill in SERVER_IP and SSH_KEY." >&2
  exit 1
fi
# shellcheck disable=SC1091
set -a; . ./.env.release; set +a
SSH_KEY="${SSH_KEY/#\~/$HOME}"
: "${SERVER_IP:?Set SERVER_IP in .env.release}"
SSH_USER="${SSH_USER:-ubuntu}"
APP_DIR=/opt/littlemoments
TARGET="$SSH_USER@$SERVER_IP"
SSH_OPTS=(-i "$SSH_KEY" -o StrictHostKeyChecking=accept-new -o ConnectTimeout=10)

[[ -f "$SSH_KEY" ]] || { echo "SSH key not found: $SSH_KEY" >&2; exit 1; }
chmod 400 "$SSH_KEY"

echo "==> Checking the server is reachable"
if ! ssh "${SSH_OPTS[@]}" "$TARGET" true; then
  echo "Cannot SSH to $TARGET. If it timed out, your home IP has probably changed:" >&2
  echo "Lightsail → instance → Networking → edit the SSH rule → set it to your current IP." >&2
  exit 1
fi

if [[ -n "$(git status --porcelain)" ]]; then
  echo "    Note: you have uncommitted changes; they WILL be included in this release."
fi
echo "    Releasing commit $(git rev-parse --short HEAD) on branch $(git branch --show-current)"

# Lightsail servers are x86_64; this Mac may be Apple silicon (arm64), so build for amd64.
PLATFORM=linux/amd64
echo "==> Building images for $PLATFORM (the first build takes 15–30 minutes, later ones are faster)"
docker build --platform "$PLATFORM" -f infrastructure/docker/backend.Dockerfile --target runtime -t little-moments-api:latest .
docker build --platform "$PLATFORM" -f infrastructure/docker/backend.Dockerfile --target migrate -t little-moments-migrate:latest .
# The "Get the app" page links to the APK served by this server (scripts/publish-apk.sh uploads it).
ANDROID_DOWNLOAD_URL="${ANDROID_DOWNLOAD_URL:-https://$SERVER_IP/downloads/little-moments.apk}"
docker build --platform "$PLATFORM" -f infrastructure/docker/web.Dockerfile \
  --build-arg EXPO_PUBLIC_ANDROID_DOWNLOAD_URL="$ANDROID_DOWNLOAD_URL" \
  -t little-moments-web:latest .

echo "==> Copying images to the server (a few hundred MB, compressed)"
docker save little-moments-api:latest little-moments-migrate:latest little-moments-web:latest \
  | gzip -1 \
  | ssh "${SSH_OPTS[@]}" "$TARGET" 'gunzip | docker load'

echo "==> Copying the compose file and server scripts"
ssh "${SSH_OPTS[@]}" "$TARGET" "mkdir -p $APP_DIR/scripts $APP_DIR/downloads"
scp "${SSH_OPTS[@]}" -q docker-compose.prod.yml .env.production.example "$TARGET:$APP_DIR/"
scp "${SSH_OPTS[@]}" -q scripts/server/deploy.sh scripts/server/backup-db.sh "$TARGET:$APP_DIR/scripts/"

if [[ "${1:-}" == "--no-deploy" ]]; then
  echo "Copied. Not deployed (--no-deploy). Next: create $APP_DIR/.env.production on the server."
  exit 0
fi

echo "==> Deploying on the server"
ssh "${SSH_OPTS[@]}" "$TARGET" "bash $APP_DIR/scripts/deploy.sh"
echo
echo "Live at https://$SERVER_IP"
