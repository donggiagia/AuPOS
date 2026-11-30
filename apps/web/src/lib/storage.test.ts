// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { openDB } from 'idb';
import type { LocalOrder, Product, Session } from '@pos/shared';
import { insertOrder, getOrder, ownerOrders, putOrder, deviceId } from './storage';
import { calculateTotals } from './money';
import { flushOutbox } from './sync';

const owner: Session = {
  user: { id: 'user-a', tenantId: 'tenant-a', name: 'A', email: 'a@test', role: 'admin' },
  branches: [],
};
const other: Session = { ...owner, user: { ...owner.user, id: 'user-b' } };
function row(id = crypto.randomUUID()): LocalOrder {
  return {
    id,
    userId: owner.user.id,
    tenantId: owner.user.tenantId,
    branchId: 'branch-a',
    syncStatus: 'pending',
    attempts: 0,
    nextRetryAt: 0,
    draft: {
      id,
      deviceId: 'device-a',
      branchId: 'branch-a',
      createdAt: new Date().toISOString(),
      serviceType: 'takeaway',
      tableId: null,
      customerName: '',
      notes: '',
      paymentMethod: 'cash',
      cashReceived: 25000,
      items: [],
      offline: true,
    },
    receipt: {
      id,
      receiptNo: 'TMP',
      branchId: 'branch-a',
      createdAt: new Date().toISOString(),
      receivedAt: new Date().toISOString(),
      serviceType: 'takeaway',
      tableId: null,
      tableName: null,
      customerName: '',
      notes: '',
      paymentMethod: 'cash',
      cashReceived: 25000,
      change: 0,
      total: 25000,
      subtotal: 25000,
      tax: 0,
      status: 'paid',
      kitchenStatus: 'new',
      version: 1,
      items: [],
      stockWarnings: [],
    },
  };
}
beforeEach(async () => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  // Initialize schema through application first.
  await ownerOrders(owner);
  const db = await openDB('pos-au-v1');
  await db.clear('orders');
  await db.clear('meta');
  db.close();
});
describe('Durable outbox invariants', () => {
  it('retains an entire paid receipt before allowing success, scoped to its owner', async () => {
    const original = row();
    await insertOrder(original);
    expect(await getOrder(original.id)).toEqual(original);
    expect(await ownerOrders(other)).toHaveLength(0);
    expect(await ownerOrders(owner, 'different-branch')).toHaveLength(0);
  });
  it('never overwrites an existing UUID on checkout', async () => {
    const original = row();
    await insertOrder(original);
    await expect(
      insertOrder({ ...original, draft: { ...original.draft, cashReceived: 99999 } })
    ).rejects.toThrow();
    expect((await getOrder(original.id))?.draft.cashReceived).toBe(25000);
  });
  it('uses one durable device id', async () => {
    expect(await deviceId()).toBe(await deviceId());
  });
  it('retries an unchanged payload after a lost acknowledgement', async () => {
    const original = row();
    await insertOrder(original);
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockRejectedValueOnce(new Error('connection dropped'))
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              results: [
                { id: original.id, status: 'accepted', order: { ...original.receipt, receiptNo: 'AU-0001' } },
              ],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          )
        )
    );
    await expect(flushOutbox(owner, true)).rejects.toThrow();
    expect((await getOrder(original.id))?.syncStatus).toBe('pending');
    await flushOutbox(owner, true);
    expect((await getOrder(original.id))?.syncStatus).toBe('synced');
    const calls = vi.mocked(fetch).mock.calls;
    expect(JSON.parse(String(calls[0][1]?.body))).toEqual(JSON.parse(String(calls[1][1]?.body)));
    expect((await getOrder(original.id))?.receipt.receiptNo).toBe('AU-0001');
  });
  it('keeps a rejected paid order for review instead of silently dropping it', async () => {
    const original = row();
    await insertOrder(original);
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          new Response(
            JSON.stringify({
              results: [
                {
                  id: original.id,
                  status: 'rejected',
                  code: 'QUOTE_EXPIRED',
                  message: 'Hết hạn',
                  retryable: false,
                },
              ],
            }),
            { status: 200 }
          )
        )
    );
    await flushOutbox(owner, true);
    expect((await getOrder(original.id))?.syncStatus).toBe('review');
    expect((await getOrder(original.id))?.draft).toEqual(original.draft);
  });
  it('preserves pending data on session expiry and never sends another user’s outbox', async () => {
    const original = row();
    await insertOrder(original);
    const stranger = { ...row(), userId: other.user.id };
    await putOrder(stranger);
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          new Response(JSON.stringify({ error: { code: 'UNAUTHENTICATED', message: 'Đăng nhập lại' } }), {
            status: 401,
          })
        )
    );
    await expect(flushOutbox(owner, true)).rejects.toThrow('Đăng nhập lại');
    expect((await getOrder(original.id))?.syncStatus).toBe('pending');
    expect(JSON.parse(String(vi.mocked(fetch).mock.calls[0][1]?.body)).orders).toHaveLength(1);
  });
});
describe('VND arithmetic', () => {
  it('rounds tax per line and keeps amounts integral', () => {
    const product = { price: 12345, taxBps: 800 } as Product;
    expect(
      calculateTotals([
        { product, quantity: 3 },
        { product: { ...product, price: 15001 }, quantity: 2 },
      ])
    ).toEqual({ subtotal: 67037, tax: 5363, total: 72400 });
  });
});
