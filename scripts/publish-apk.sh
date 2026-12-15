#!/usr/bin/env bash
# Put the Android app (.apk) on the server, so the website's "Get the app" page can offer it at
#   https://<SERVER_IP>/downloads/little-moments.apk
#
#   bash scripts/publish-apk.sh                 newest FINISHED Android "preview" build on Expo
#   bash scripts/publish-apk.sh <https-url>     a specific build artifact URL
#   bash scripts/publish-apk.sh <file.apk>      an .apk file on this Mac
#
# Run it after each new Android build. The link stays the same, so nothing else needs changing.
# Reads SERVER_IP / SSH_KEY from .env.release. The Expo lookup needs `npx eas-cli login` once.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

[[ -f .env.release ]] || { echo "Missing .env.release (copy .env.release.example)." >&2; exit 1; }
# shellcheck disable=SC1091
set -a; . ./.env.release; set +a
SSH_KEY="${SSH_KEY/#\~/$HOME}"
: "${SERVER_IP:?Set SERVER_IP in .env.release}"
TARGET="${SSH_USER:-ubuntu}@$SERVER_IP"
SSH_OPTS=(-i "$SSH_KEY" -o StrictHostKeyChecking=accept-new -o ConnectTimeout=10)
REMOTE_DIR=/opt/littlemoments/downloads

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
APK="$WORK/little-moments.apk"
SOURCE="${1:-}"

if [[ -z "$SOURCE" ]]; then
  echo "==> Finding the newest finished Android preview build on Expo"
  SOURCE="$(cd apps/mobile && npx --yes eas-cli@latest build:list --platform android --status finished \
      --build-profile preview --limit 1 --json --non-interactive 2>/dev/null \
    | python3 -c 'import json,sys; b=json.load(sys.stdin); a=(b[0].get("artifacts") or {}) if b else {}; print(a.get("buildUrl") or a.get("applicationArchiveUrl") or "")')"
  [[ -n "$SOURCE" ]] || { echo "No finished Android preview build found (are you logged in? npx eas-cli login)." >&2; exit 1; }
fi

if [[ -f "$SOURCE" ]]; then
  cp "$SOURCE" "$APK"
elif [[ "$SOURCE" == https://* ]]; then
  echo "==> Downloading $SOURCE"
  curl -fL --proto '=https' --retry 3 -o "$APK" "$SOURCE"
else
  echo "Not a file or https URL: $SOURCE" >&2; exit 1
fi

# An .apk is a ZIP archive: refuse anything else (an error page, a truncated download).
if [[ "$(head -c 2 "$APK")" != "PK" ]]; then
  echo "That download is not an APK file; nothing was published." >&2; exit 1
fi
echo "    $(du -h "$APK" | cut -f1), sha256 $(shasum -a 256 "$APK" | cut -c1-16)…"

echo "==> Uploading to the server"
ssh "${SSH_OPTS[@]}" "$TARGET" "mkdir -p $REMOTE_DIR"
scp "${SSH_OPTS[@]}" -q "$APK" "$TARGET:$REMOTE_DIR/little-moments.apk.partial"
# Swap in the new file in one step, so a phone never downloads a half-uploaded APK.
ssh "${SSH_OPTS[@]}" "$TARGET" "chmod 644 $REMOTE_DIR/little-moments.apk.partial && mv $REMOTE_DIR/little-moments.apk.partial $REMOTE_DIR/little-moments.apk"

URL="https://$SERVER_IP/downloads/little-moments.apk"
CODE="$(curl -s -o /dev/null -w '%{http_code}' -I "$URL" || true)"
if [[ "$CODE" == "200" ]]; then
  echo "Published: $URL"
else
  echo "Uploaded, but $URL answered HTTP $CODE. Has the web gateway been released with /downloads support? Run scripts/release.sh." >&2
  exit 1
fi
