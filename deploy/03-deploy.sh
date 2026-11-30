#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ ! -f .env ]]; then echo 'Missing .env: run bash deploy/02-configure.sh first.' >&2; exit 1; fi
if ! docker info >/dev/null 2>&1; then echo 'Docker daemon not accessible.' >&2; exit 1; fi
if ! docker compose config --quiet; then echo 'Invalid Compose configuration.' >&2; exit 1; fi
# This does not stop or modify OpenLiteSpeed/MariaDB/other existing sites.
echo 'Starting PostgreSQL 17 and POS AU (first build downloads images and packages).'
docker compose up -d --build --wait db app
echo
printf '%s\n' 'Container status:'
docker compose ps
printf '%s\n' 'Local API health:'
APP_PORT_CHECK=$(sed -n 's/^APP_PORT=//p' .env | tail -n 1)
APP_PORT_CHECK=${APP_PORT_CHECK:-3100}
curl --fail --silent --show-error --max-time 15 "http://127.0.0.1:${APP_PORT_CHECK}/api/health"
echo
printf '%s\n' 'PostgreSQL server version:'
docker compose exec -T db psql -U pos_au -d pos_au -tAc 'SHOW server_version;'
echo 'SUCCESS: local POS and PostgreSQL work. DNS + CyberPanel SSL + reverse proxy are separate steps.'
echo 'Optional pgAdmin: docker compose --profile admin up -d pgadmin'
