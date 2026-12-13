#!/usr/bin/env bash
# Point the local dev setup at this computer's current Wi-Fi/LAN address.
# Run whenever the address changes (phones and other computers reach the dev servers through it).
# Usage: npm run lan-ip            (auto-detect)
#        npm run lan-ip -- 10.0.0.5
set -euo pipefail
cd "$(dirname "$0")/.."

IP="${1:-}"
if [ -z "$IP" ]; then
  IP="$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || hostname -I 2>/dev/null | awk '{print $1}' || true)"
fi
if [ -z "$IP" ]; then
  echo "Couldn't detect the LAN IP. Pass it explicitly: npm run lan-ip -- 192.168.1.20" >&2
  exit 1
fi

set_var() { # file key value
  local file="$1" key="$2" value="$3"
  touch "$file"
  if grep -q "^${key}=" "$file"; then
    sed -i.bak "s#^${key}=.*#${key}=${value}#" "$file" && rm -f "$file.bak"
  else
    printf '%s=%s\n' "$key" "$value" >> "$file"
  fi
}

set_var .env LAN_IP "$IP"
set_var apps/mobile/.env EXPO_PUBLIC_API_URL "http://${IP}:4000/api/v1"
set_var apps/backend/.env S3_PUBLIC_ENDPOINT "http://${IP}:8333"
set_var apps/backend/.env CORS_ORIGINS "http://localhost:8081,http://${IP}:8081,http://127.0.0.1:8081,https://${IP}:8443,https://localhost:8443"

echo "LAN IP set to ${IP}."
echo "Restart to apply: docker compose up -d https · the API (npm run backend:dev) · Expo (npm run mobile:start)"
echo "Phones (Expo Go):  exp://${IP}:8081"
echo "Web (secure):      https://${IP}:8443   ·  this computer: https://localhost:8443"
