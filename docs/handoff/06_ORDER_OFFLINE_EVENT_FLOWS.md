# Orders, open checks, payment, KDS and offline event flows

## Unified order lifecycle (target)
Use separate status dimensions, all server-validated and audited:

- `order_status`: draft -> pending_approval -> confirmed -> preparing -> ready -> completed; rejection/cancel only where allowed. Dine-in checks can remain `open` while kitchen works and before bill settlement.
- `payment_status`: unpaid -> pending -> paid / partially_paid -> (partially_refunded / refunded); failed attempts distinct. NEVER infer paid from an order confirmation.
- `kitchen_status`: queued -> sent -> in_progress -> ready -> served, with cancellations/refire per ticket line.

**Actual CUKCUK photos:** online order success `#OD240002` then mobile Manager shows `Need approval` and payment `Unpaid`. Later statuses are design proposal, not verified internals.

## Channels
| Channel | Source of order | When sends to KDS | Required tests |
|---|---|---|---|
| Cashier POS dine-in | paid or OPEN check | explicit Send to Kitchen BEFORE payment | duplicate send, seat/course, cancellation |
| Online pickup | public customer checkout | after staff approval or preconfigured auto-approve | store offline; notification retries; unpaid pickup |
| QR dine-in | signed table token | per branch QR rule, possibly auto-send | table spoof/reuse, call another round |
| Kiosk | paired device/token | only when payment and approval rules satisfied | token revoke, no false paid, receipt once |

## Offline client state machine
`LOCAL_DRAFT -> DURABLE_OUTBOX -> SUBMITTED -> ACKED | NEEDS_REVIEW`. Any retry keeps original UUID, snapshot, device and amount. Duplicate retries return original order (same hash), conflicting payload must reject and request manager review. Isolation keys include tenant_id + branch_id + user_id + device_id; changing server/domain blocks while outbox has unacked orders. If media/browser cache cleared, prevent silent loss by status display + operator SOP.

## Idempotent write workflow
1. Client captures a stable operation UUID before committing a local order.
2. Local transaction commits order plus outbox before UI acknowledges offline success.
3. On reconnect, POST same operation UUID, line snapshots and hash.
4. API authenticates, validates scope and signed quote/tax/limits, serializes idempotency, writes order + line snapshots + ledger + outbox events in one PG transaction.
5. Commit, then response and SSE NOTIFY. Failure after commit and before response must be harmless on retry.
6. Event consumers deliver notifications/print intents from persisted outbox with dedupe key.

## Realtime
PostgreSQL LISTEN/NOTIFY for wake-up, SSE for web/tablet; use cursor/version fetch on reconnect because NOTIFY can be missed. Manager push via provider (FCM/APNs or approved service) and durable notification-delivery status, do not reveal customer PII on lock screen. `EventSource` reconnect does not itself replay missing domain events without server cursors.

## Connection loss policy
- Cashier: signed cached price with expiry and cash-only offline unless payment provider explicitly supports certified offline transactions; warn about stock estimate and sync debt.
- Customer Online: web server remains online while branch terminals might not; track branch heartbeat, pause/cap orders or show clear pending confirmation policy.
- Kiosk: do not authorize offline payments or pretend order was accepted; fail closed on unknown server status.
- KDS: optionally cache READ-only tickets, but write actions must queue with version checks and visible stale warning; no silent completion under disconnected state.

## Refund/void/cancel
Manager-controlled reason codes, audit actor/timestamp, explicit stock restoration and kitchen cancellation; payment refund from provider and accounting ledger separate. Never delete a receipt or overwrite settled amount.
