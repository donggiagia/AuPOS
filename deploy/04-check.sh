#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
echo '== Container status =='
docker compose ps
echo '== POS local API health =='
curl -i --max-time 10 http://127.0.0.1:3100/api/health || true
echo '== Database version =='
docker compose exec -T db psql -U pos_au -d pos_au -c 'SHOW server_version;' || true
echo '== pgAdmin local status (optional) =='
curl -Is --max-time 5 http://127.0.0.1:5050/login | head -4 || true
echo '== Public domain (after CyberPanel setup) =='
curl -I --max-time 10 https://pos.example.com || true
echo '== Docker resources =='
docker stats --no-stream || true
