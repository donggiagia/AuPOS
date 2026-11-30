#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
umask 077
mkdir -p backups
chmod 700 backups
BACKUP="backups/pos-au-$(date -u +%Y%m%dT%H%M%SZ).dump"
if [[ -e "$BACKUP" ]]; then echo 'Backup already exists (retry in a second).' >&2; exit 1; fi
if docker compose exec -T db pg_dump -U pos_au -d pos_au -Fc > "$BACKUP"; then
  if [[ ! -s "$BACKUP" ]]; then rm -f "$BACKUP"; echo 'Empty backup' >&2; exit 1; fi
  chmod 600 "$BACKUP"
  echo "Backup created: $BACKUP"
  echo 'IMPORTANT: Copy an encrypted backup OFF this VPS and periodically test restore.'
else
  rm -f "$BACKUP"; echo 'Backup FAILED' >&2; exit 1
fi
