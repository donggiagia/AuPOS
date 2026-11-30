# QA / release acceptance — commercial go/no-go gate

## Definition of Done (each task)
- Owner requirement traced to a testable acceptance item; change isolated in Git branch and reviewed; DB migration tested on disposable PG17; API auth/branch isolation/invariants documented.
- Strict TS typecheck, clean production builds, unit/integration/E2E tests, important UI accessibility tests and resource footprint.
- Stable rollback, no external PCI or PII exposure, release notes, operator instructions, backup verification and test evidence.

## System E2E acceptance scenarios
| Scenario | Evidence required |
|---|---|
| GST inclusive and mixed GST-free | cents exact incl. discount, tips/fees, receipt/tax invoice, 5c cash settlement |
| Table with Guest1 + Guest2 same product different modifiers | unique line IDs, independent routes/invoice/split, correct total |
| Open check -> send to Bar/Kitchen -> add more -> pay later | ticket per send delta, no duplicate, KDS consistent |
| Dine-in transfer and split | table states correct, receipts match, no lost guest/membership |
| Device offline cash sale -> restart -> online -> retry after lost reply | durable unacked outbox; one receipt, one stock movement/ledger event |
| Price change on Web Manager during offline | signed snapshot expiry + manager review, no silent repricing |
| Two branch users / tenant A vs B | 403 or 404 for unauthorized data/event/KDS/printer management |
| Online order #X paid-on-pickup | success page, `Pending approval` + `Unpaid`, Manager push, server state survives notification failure |
| Cancel/refund/dispute | audit reason, no over-refund, stock/kitchen compensation and invoice evidence |
| Kiosk attempts duplicate order and unverified payment | idempotent, never marks PAID from a client claim |
| Kitchen parallel stations + final assembly | correct unlock when both tasks finished, cancel/undo/refire not orphaned |
| Print Cashier 80/50, Bar/Kitchen 80/50 across transports | physical output and encoding photos, offline failure/reprint policy |
| Branch trading date Sydney daylight saving boundary | reports by configured local business day and ledger totals reconcile |
| Server lost while POS local outbox has orders | recovered with no loss and no cross-server migration |
| Full VPS restart/PG restore from offsite backup | application and historical financial data validated |
| Manager phone push with app backgrounded/locked | minimal PII, app opens authorized order, retries and permissions |
| Legacy v1.3 data migration | old receipts/currency/GST unchanged, new writes correct, documented rollback |

## Static check commands (on suitable developer workstation)
```bash
npm ci
npm run typecheck
npm run build
npm run test
node --test tests/kds-kiosk/logic.test.mjs
# Review tests/run-integration.mjs; run against disposable local PostgreSQL 17 only.
```

## Deployment gate
Do not declare COMMERCIALLY READY unless owner signs off all P0/P1 flows, data validation and financial reconciliation with actual equipment, branch operational instructions, threat model, privacy/ATO tax invoice requirements, backups and recovery drill. Current v1.6 is PILOT and not approved for actual money/production migration.

## Handoff verification performed
- SHA integrity of shipped archives to be included in package manifest.
- 5 KDS/Kiosk pure logic tests PASS; shell script syntax PASS.
- Full npm install timed out, so typecheck FAIL due incomplete package install (missing type declarations). Full build/PG integration NOT passed in this handoff.
- No owner OVHcloud SSH/VPS access or equipment validation was performed.

## International localization release gate (NEW)
- Refer to `19_GLOBAL_I18N_MARKETS.md` and `20_I18N_RELEASE_GATE.md` for separate sign-off per locale/market. Every preview language has incomplete translation coverage today.
- Verify flag icons offline on Windows/tablet/kiosk, live selection without reloading/loss of carts or unsynced outbox, `html.lang/dir` and regional number/date formatting while keeping AUD/tax/order amounts from business settings.
- Verify all UI namespaces, errors, printer receipts, push notifications, product description translations and legal/payment text with native-language review. RTL and accessibility must pass. No international commercial release until market reviewer signs off.
- Static audit: `npm run i18n:check`; export: `npm run i18n:export`. Neither certifies legal/tax or full translation readiness.
