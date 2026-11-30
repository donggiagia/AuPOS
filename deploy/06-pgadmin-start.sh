#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
docker compose --profile admin up -d pgadmin
echo 'pgAdmin 4 is bound to 127.0.0.1:5050 (VPS only).'
echo 'SSH forward from Windows: ssh -N -L 5050:127.0.0.1:5050 root@192.0.2.10'
echo 'Then open http://localhost:5050 on YOUR computer.'
echo 'Credentials are in .env (PGADMIN_EMAIL / PGADMIN_PASSWORD). Do NOT post them.'
