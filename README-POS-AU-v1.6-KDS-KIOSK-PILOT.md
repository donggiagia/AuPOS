# POS AU v1.6 — KDS + Self-order Kiosk Pilot

**Experimental feature branch — do not replace the running POS on the VPS.**

This is the original POS AU fullstack source extended with new React touch screens and PostgreSQL 17 migration:

- `/kds` — Kitchen Display System (staff login, per-station preparation tickets and task transitions).
- `/kiosk` — Customer self-order kiosk (manager pairs device once, guest menu, cart, unpaid order number).
- Dashboard-referenced kitchen routing: parallel tasks and final assembly, manager-configured by product.
- Manual sold-out toggles by branch; kiosk menu and backend checkout both validate them.
- Kiosk default AUD incl. GST 10% / explicit GST-free support in underlying schema.
- PWA manifests for tablet/kiosk, changing kiosk welcome background by manager only.

## IMPORTANT PILOT SAFETY LIMITS

1. `ENABLE_KIOSK_PILOT_CASH=false` by default. A kiosk order is **not** a payment. Cash settlement is not integrated with the original POS sales ledger and is **not suitable for actual store money**.
2. Existing POS order tax handling is still exclusive: its total adds tax on top. Kiosk pilot tax handling is inclusive. **Unify this before real sales.**
3. The existing legacy order line PK `(order_id,product_id)` needs an upgrade to support different modifiers of the same menu item. Kiosk pilot currently only lists base items.
4. Production hardware print, Tyro/PAX, sound notifications, dedicated kitchen role, card gateway, refund, receipt printer, offline queue and Android/Windows install packages are not implemented in this pilot.
5. Docker/PostgreSQL end-to-end build/tests were **not** run in this environment. Syntax and 5 pure business-logic tests passed; full tests need dependencies and actual DB.

## Where to look

- `docs/kds-kiosk/POS-AU-v1.6-KE-HOACH-KDS-KIOSK.md` — verified CUKCUK reference, requirements, schema and staged rollout.
- `docs/kds-kiosk/HUONG-DAN-CHAY-THU.md` — cautious staging setup for OVHcloud/CyberPanel/Bitvise.
- `apps/api/migrations/003_kds_kiosk.sql` — additive PostgreSQL 17 schema.
- `apps/api/src/kds-kiosk.ts`, `kitchen-core.ts` — new API and KDS routing.
- `apps/web/src/verticals/KdsApp.tsx`, `KioskApp.tsx` — touch screens.
- `tests/kds-kiosk/logic.test.mjs` — 5 independent logic tests.

## Build on a suitable development machine

```bash
npm ci
npm run typecheck
npm run build
npm run test
```

Run a PostgreSQL 17 integration test with data in a **disposable** DB, never a live POS database.

The ZIP intentionally contains source files and **no stale `dist`**. A fresh Docker build compiles them in the build image.
