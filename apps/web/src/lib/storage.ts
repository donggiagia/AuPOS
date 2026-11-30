import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Bootstrap, LocalOrder, Session } from '@pos/shared';

interface PosDB extends DBSchema {
  meta: { key: string; value: unknown };
  snapshots: { key: string; value: Bootstrap };
  orders: {
    key: string;
    value: LocalOrder;
    indexes: { owner: [string, string]; branch: [string, string, string] };
  };
}
let connection: Promise<IDBPDatabase<PosDB>> | undefined;
const database = () =>
  (connection ??= openDB<PosDB>('pos-au-v1', 1, {
    upgrade(db) {
      db.createObjectStore('meta');
      db.createObjectStore('snapshots');
      const orders = db.createObjectStore('orders', { keyPath: 'id' });
      orders.createIndex('owner', ['tenantId', 'userId']);
      orders.createIndex('branch', ['tenantId', 'userId', 'branchId']);
    },
  }));
export const scope = (session: Session, branchId: string) =>
  `${session.user.tenantId}:${session.user.id}:${branchId}`;
export async function getSession() {
  return (await (await database()).get('meta', 'session')) as Session | undefined;
}
export async function putSession(session: Session | null) {
  await (await database()).put('meta', session, 'session');
}
export async function lastBranch(session: Session) {
  return (await (await database()).get('meta', `branch:${session.user.tenantId}:${session.user.id}`)) as
    | string
    | undefined;
}
export async function setLastBranch(session: Session, id: string) {
  await (await database()).put('meta', id, `branch:${session.user.tenantId}:${session.user.id}`);
}
export async function saveSnapshot(snapshot: Bootstrap) {
  await (await database()).put('snapshots', snapshot, scope(snapshot, snapshot.branch.id));
}
export async function getSnapshot(session: Session, branchId: string) {
  return (await database()).get('snapshots', scope(session, branchId));
}
export async function putOrder(order: LocalOrder) {
  const db = await database();
  const transaction = db.transaction('orders', 'readwrite', { durability: 'strict' });
  await Promise.all([transaction.store.put(order), transaction.done]);
}
export async function insertOrder(order: LocalOrder) {
  const db = await database();
  const transaction = db.transaction('orders', 'readwrite', { durability: 'strict' });
  await Promise.all([transaction.store.add(order), transaction.done]);
}
export async function getOrder(id: string) {
  return (await database()).get('orders', id);
}
export async function ownerOrders(session: Session, branchId?: string) {
  const db = await database();
  const values = branchId
    ? await db.getAllFromIndex('orders', 'branch', [session.user.tenantId, session.user.id, branchId])
    : await db.getAllFromIndex('orders', 'owner', [session.user.tenantId, session.user.id]);
  return values.sort((a, b) => b.draft.createdAt.localeCompare(a.draft.createdAt));
}
export async function deviceId() {
  const db = await database();
  const transaction = db.transaction('meta', 'readwrite');
  let id = (await transaction.store.get('deviceId')) as string | undefined;
  if (!id) {
    id = crypto.randomUUID();
    await transaction.store.put(id, 'deviceId');
  }
  await transaction.done;
  return id;
}
export async function requestPersistence() {
  if (navigator.storage?.persist) return navigator.storage.persist();
  return false;
}
export async function adjustmentOperation(
  session: Session,
  branchId: string,
  productId: string,
  delta: number,
  reason: string
) {
  const key = `adjust:${scope(session, branchId)}:${JSON.stringify([productId, delta, reason])}`;
  const db = await database();
  const tx = db.transaction('meta', 'readwrite');
  let id = (await tx.store.get(key)) as string | undefined;
  if (!id) {
    id = crypto.randomUUID();
    await tx.store.put(id, key);
  }
  await tx.done;
  return { key, id };
}
export async function acknowledgeAdjustment(key: string) {
  await (await database()).delete('meta', key);
}
// Acknowledged receipts can be evicted; pending/review records are never pruned.
export async function pruneAcknowledged(session: Session) {
  const records = await ownerOrders(session);
  const synced = records.filter((r) => r.syncStatus === 'synced');
  const old = synced.slice(200).filter((r) => Date.parse(r.draft.createdAt) < Date.now() - 30 * 86400_000);
  if (!old.length) return;
  const db = await database();
  const tx = db.transaction('orders', 'readwrite');
  for (const row of old) await tx.store.delete(row.id);
  await tx.done;
}
