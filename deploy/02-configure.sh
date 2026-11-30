#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
umask 077
DOMAIN="${1:-pos.example.com}"
if [[ ! "$DOMAIN" =~ ^[a-zA-Z0-9]([a-zA-Z0-9.-]*[a-zA-Z0-9])?$ ]] || [[ "$DOMAIN" != *.* ]]; then
  echo 'ERROR: invalid domain.' >&2; exit 1
fi
if [[ -e .env ]]; then
  echo 'SAFE STOP: .env already exists; preserving original credentials and business data.'
  echo 'If previously installed from another version, see deploy/UPGRADE.md.'
  exit 0
fi
if ! command -v openssl >/dev/null 2>&1; then
  echo 'Install openssl first (dnf install -y openssl).' >&2; exit 1
fi
if [[ -z "${PGADMIN_EMAIL:-}" ]]; then
  if [[ ! -t 0 ]]; then
    echo 'Set PGADMIN_EMAIL to your real administrative email before running unattended.' >&2; exit 1
  fi
  read -r -p 'pgAdmin administrator email (your real email): ' PGADMIN_EMAIL
fi
if [[ ! "$PGADMIN_EMAIL" =~ ^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$ ]]; then
  echo 'Invalid pgAdmin email.' >&2; exit 1
fi
APP_SECRET="$(openssl rand -hex 48)"
DB_PASSWORD="$(openssl rand -hex 24)"
PGADMIN_PASSWORD="$(openssl rand -hex 24)"
# Read-only admin port by SSH forwarding, no public database service.
( set -o noclobber; cat > .env <<EOF
# POS AU production secrets. Do not upload this file to public_html or Git.
APP_SECRET=$APP_SECRET
DB_PASSWORD=$DB_PASSWORD
APP_ORIGIN=https://$DOMAIN
COOKIE_SECURE=true
TRUST_PROXY_HOPS=1
BIND_ADDRESS=127.0.0.1
APP_PORT=3100
SEED_DEMO=false
PGADMIN_EMAIL=$PGADMIN_EMAIL
PGADMIN_PASSWORD=$PGADMIN_PASSWORD
PGADMIN_PORT=5050
EOF
)
chmod 600 .env
echo 'Created .env (mode 600) and three random keys.'
echo "App origin: https://$DOMAIN"
echo 'Secrets intentionally NOT printed. Keep backups of .env securely.'
echo 'Next: bash deploy/03-deploy.sh'
