#!/bin/sh
# Run from repository root. Requires Docker Compose and a running database.
set -eu
mkdir -p backups
backup_file="backups/pos-au-$(date -u +%Y%m%dT%H%M%SZ).dump"
docker compose exec -T db pg_dump -U pos_au -d pos_au -Fc > "$backup_file"
if [ ! -s "$backup_file" ]; then
  echo 'Backup empty; check database connection.' >&2
  exit 1
fi
echo "Backup written: $backup_file"
