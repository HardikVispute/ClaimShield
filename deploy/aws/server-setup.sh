#!/usr/bin/env bash
set -euo pipefail

if [ "${1:-}" = "" ]; then
  echo "Usage: sudo bash server-setup.sh <PUBLIC_DOMAIN>"
  exit 1
fi

PUBLIC_DOMAIN="$1"
APP_DIR="/opt/claimshield"
APP_USER="${SUDO_USER:-ubuntu}"

export DEBIAN_FRONTEND=noninteractive

echo "==> [1/6] Installing system packages..."
apt-get update -y
apt-get install -y python3-venv python3-pip curl gnupg ca-certificates ufw debian-keyring debian-archive-keyring apt-transport-https

# Node.js 20 LTS (required for Next.js 16)
if ! command -v node >/dev/null 2>&1 || [ "$(node -v | sed 's/v\([0-9]*\).*/\1/')" -lt 20 ]; then
  curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
  apt-get install -y nodejs
fi

# Caddy reverse proxy with automatic HTTPS (Let's Encrypt)
if ! command -v caddy >/dev/null 2>&1; then
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | tee /etc/apt/sources.list.d/caddy-stable.list >/dev/null
  apt-get update -y
  apt-get install -y caddy
fi

echo "==> [2/6] Configuring UFW firewall (only 22, 80, 443 open)..."
ufw default deny incoming
ufw default allow outgoing
ufw allow 22/tcp
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable

echo "==> [3/6] Setting up Python backend virtualenv & secure vault dirs..."
mkdir -p "${APP_DIR}/backend/data" "${APP_DIR}/backend/vault/bills" "${APP_DIR}/backend/vault/docs"
chown -R "${APP_USER}:${APP_USER}" "${APP_DIR}"
chmod 700 "${APP_DIR}/backend/data" "${APP_DIR}/backend/vault" "${APP_DIR}/backend/vault/bills" "${APP_DIR}/backend/vault/docs"
if [ -f "${APP_DIR}/backend/.env" ]; then
  chmod 600 "${APP_DIR}/backend/.env"
fi

sudo -u "${APP_USER}" bash -c "
  set -euo pipefail
  cd '${APP_DIR}/backend'
  if [ ! -d .venv ]; then
    python3 -m venv .venv
  fi
  .venv/bin/pip install --upgrade pip
  .venv/bin/pip install -r requirements.txt
"

echo "==> [4/6] Building Next.js frontend for https://${PUBLIC_DOMAIN}..."
# Add 1 GB swap if memory < 1.5 GB so npm build never OOMs on Free-Tier t3.micro / t2.micro
TOTAL_MEM_MB=$(free -m | awk '/^Mem:/{print $2}')
if [ "${TOTAL_MEM_MB}" -lt 1500 ] && [ ! -f /swapfile ]; then
  fallocate -l 1G /swapfile || dd if=/dev/zero of=/swapfile bs=1M count=1024
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

sudo -u "${APP_USER}" bash -c "
  set -euo pipefail
  cd '${APP_DIR}/frontend'
  echo 'NEXT_PUBLIC_API_URL=https://${PUBLIC_DOMAIN}' > .env.production.local
  chmod 600 .env.production.local
  npm ci --omit=optional || npm install
  npm run build
"

echo "==> [5/6] Configuring hardened systemd services & Caddy TLS..."
cat > /etc/systemd/system/claimshield-backend.service <<EOF
[Unit]
Description=ClaimShield FastAPI Backend
After=network.target

[Service]
Type=simple
User=${APP_USER}
WorkingDirectory=${APP_DIR}/backend
EnvironmentFile=${APP_DIR}/backend/.env
ExecStart=${APP_DIR}/backend/.venv/bin/uvicorn main:app --host 127.0.0.1 --port 8000 --workers 1
Restart=always
RestartSec=3
NoNewPrivileges=true
PrivateTmp=true

[Install]
WantedBy=multi-user.target
EOF

cat > /etc/systemd/system/claimshield-frontend.service <<EOF
[Unit]
Description=ClaimShield Next.js Frontend
After=network.target claimshield-backend.service

[Service]
Type=simple
User=${APP_USER}
WorkingDirectory=${APP_DIR}/frontend
Environment=NODE_ENV=production
ExecStart=/usr/bin/npm run start -- -H 127.0.0.1 -p 3000
Restart=always
RestartSec=3
NoNewPrivileges=true
PrivateTmp=true

[Install]
WantedBy=multi-user.target
EOF

cat > /etc/caddy/Caddyfile <<EOF
${PUBLIC_DOMAIN} {
    encode gzip zstd

    handle /api/* {
        reverse_proxy 127.0.0.1:8000
    }

    handle {
        reverse_proxy 127.0.0.1:3000
    }
}
EOF

systemctl daemon-reload
systemctl enable --now claimshield-backend claimshield-frontend caddy
systemctl restart claimshield-backend claimshield-frontend caddy

echo "==> [6/6] Running local health checks..."
sleep 4
curl -fsS http://127.0.0.1:8000/api/health
echo ""
curl -fsSI http://127.0.0.1:3000/ | head -n 5
echo ""
echo "Setup complete! Live URL: https://${PUBLIC_DOMAIN}"
