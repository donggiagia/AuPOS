# POS AU development

This repository contains the pilot source from the 28 November 2026 handoff.

- `apps/web` contains React POS, printer integration, offline queues, KDS/Kiosk and i18n.
- `apps/api` contains the Express API and PostgreSQL 17 migrations. `packages/shared` contains shared contracts.
- Run `npm ci`, `npm run typecheck`, `npm run test`, `npm run build`, `npm run i18n:check` and `npm run i18n:test`. Use a disposable PostgreSQL 17 instance for integration tests.
- Fix the baseline typecheck/build and browser test before progressing to the shared AUD cents and GST-inclusive 10% pricing engine. Read `docs/handoff/05_GST_AUD_PRICING.md` and `docs/handoff/13_RELEASE_ACCEPTANCE.md`.
- Preserve historical money semantics and pending offline orders. Check tenant and branch authorization for all writes and reads. Keep kiosk pilot cash disabled.
- Use a scoped branch and pull request. Keep real credentials, backups, screenshots and private business reference files out of Git. Keep production deployments and production database changes outside development tasks unless explicitly authorized.
