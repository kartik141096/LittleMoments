#!/usr/bin/env bash
# ONE-TIME preparation of a fresh Lightsail Ubuntu server for Little Moments.
# Run it from your Mac (it is sent over SSH, nothing to copy first):
#   ssh -i ~/.ssh/littlemoments-lightsail.pem ubuntu@<STATIC_IP> 'sudo bash -s' < scripts/server/setup-server.sh
# Safe to run again: every step checks whether it is already done.
set -euo pipefail

if [[ $EUID -ne 0 ]]; then echo "Run with sudo." >&2; exit 1; fi
APP_USER=ubuntu
APP_DIR=/opt/littlemoments

echo "==> Time zone: India (backups run at 02:00 IST)"
timedatectl set-timezone Asia/Kolkata

echo "==> Security updates"
export DEBIAN_FRONTEND=noninteractive
apt-get update -q
apt-get upgrade -yq
apt-get install -yq unattended-upgrades curl ca-certificates gzip
# Install security patches automatically every day.
cat > /etc/apt/apt.conf.d/20auto-upgrades <<'EOF'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
EOF

echo "==> Swap (lets a 1 GB server survive memory spikes instead of crashing)"
if ! swapon --show | grep -q /swapfile; then
  fallocate -l 2G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi
sysctl -w vm.swappiness=10 >/dev/null
echo 'vm.swappiness=10' > /etc/sysctl.d/99-littlemoments.conf

echo "==> SSH: keys only, no passwords, no root login"
cat > /etc/ssh/sshd_config.d/99-littlemoments.conf <<'EOF'
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin no
EOF
systemctl reload ssh 2>/dev/null || systemctl reload sshd 2>/dev/null || true

echo "==> Docker"
if ! command -v docker >/dev/null; then
  curl -fsSL https://get.docker.com | sh
fi
systemctl enable --now docker
usermod -aG docker "$APP_USER"

echo "==> App folder and backup folder"
mkdir -p "$APP_DIR/scripts" /var/backups/littlemoments
chown -R "$APP_USER:$APP_USER" "$APP_DIR" /var/backups/littlemoments
chmod 700 /var/backups/littlemoments

echo "==> Nightly database backup at 02:00 IST"
CRON_LINE="0 2 * * * bash $APP_DIR/scripts/backup-db.sh >> /var/log/littlemoments-backup.log 2>&1"
touch /var/log/littlemoments-backup.log
chown "$APP_USER:$APP_USER" /var/log/littlemoments-backup.log
( crontab -u "$APP_USER" -l 2>/dev/null | grep -v 'littlemoments/scripts/backup-db.sh' || true; echo "$CRON_LINE" ) | crontab -u "$APP_USER" -

echo
echo "Done. Docker $(docker --version | cut -d' ' -f3 | tr -d ,), swap $(swapon --show --noheadings | awk '{print $3}')."
echo "Log out and back in once so the docker group applies to $APP_USER."
