#!/bin/sh
set -eu
node --import tsx apps/api/src/migrate.ts
if [ "${SEED_DEMO:-false}" = "true" ]; then
  node --import tsx apps/api/src/seed.ts
fi
exec node apps/api/dist/server.js
