#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
docker compose --profile admin stop pgadmin
echo 'pgAdmin stopped; PostgreSQL and POS stay running.'
