// @vitest-environment jsdom
/**
 * Opt-in integration of the real React hook with the real HTTP API/PostgreSQL.
 * Uses an in-memory implementation of the IndexedDB API and a DOM emulator.
 * It does NOT establish browser/service-worker compatibility or disk durability.
 * Run in tests/run-integration.mjs's process namespace through hook-runner.mjs.
 */
import 'fake-indexeddb/auto';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openDB } from 'idb';
import { transferableAbortController } from 'node:util';
import { createHmac } from 'node:crypto';
import pg from 'pg';
import type { Bootstrap, Order, Product } from '@pos/shared';
import { usePos, type CheckoutInput } from './use-pos';
import { getOrder, getSession } from './storage';
import * as storage from './storage';

const enabled = process.env.POS_HOOK_INTEGRATION === '1';
const suite = enabled ? describe : describe.skip;
const base = process.env.API_BASE_URL ?? 'http://localhost:3101';
const origin = new URL(base).origin;
const nativeFetch = globalThis.fetch.bind(globalThis);
const cookieJar = new Map<string, string>();
let networkUp = true;
const streams = new Set<HttpEventSource>();
const requests = new Set<Promise<Response>>();

function retainCookies(response: Response) {
  const headers = response.headers as Headers & { getSetCookie?: () => string[] };
  const cookies =
    headers.getSetCookie?.() ?? [headers.get('set-cookie')].filter((value): value is string => !!value);
  for (const cookie of cookies) {
    const pair = cookie.split(';', 1)[0];
    const equals = pair.indexOf('=');
    if (equals < 1) continue;
    const name = pair.slice(0, equals);
    if (/;\s*max-age=0(?:;|$)/i.test(cookie)) cookieJar.delete(name);
    else cookieJar.set(name, pair.slice(equals + 1));
  }
}

function realRequest(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  headers.set('Origin', origin);
  headers.set('Cookie', [...cookieJar].map(([name, value]) => `${name}=${value}`).join('; '));
  // Bridge the DOM emulator's AbortSignal into Node fetch's own realm.
  const controller = transferableAbortController();
  const cancel = () => controller.abort(init.signal?.reason);
  if (init.signal?.aborted) cancel();
  else init.signal?.addEventListener('abort', cancel, { once: true });
  const work = nativeFetch(new URL(path, base), { ...init, headers, signal: controller.signal }).then(
    (response) => {
      retainCookies(response);
      return response;
    }
  );
  requests.add(work);
  void work.then(
    () => requests.delete(work),
    () => requests.delete(work)
  );
  return work;
}

// Small test-only EventSource transport: real SSE bytes, real cookies, no emulated
// server events. Browser reconnect semantics remain outside this suite's scope.
class HttpEventSource extends EventTarget {
  private controller = new AbortController();
  private closed = false;
  constructor(url: string) {
    super();
    streams.add(this);
    void this.read(url).catch(() => {
      if (!this.closed) this.dispatchEvent(new Event('error'));
    });
  }
  private async read(url: string) {
    if (!networkUp) return;
    const response = await realRequest(url, {
      signal: this.controller.signal,
      headers: { Accept: 'text/event-stream' },
    });
    if (!response.ok || !response.body) throw new Error(`SSE status ${response.status}`);
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let pending = '';
    try {
      while (!this.closed) {
        const next = await reader.read();
        if (next.done) break;
        pending += decoder.decode(next.value, { stream: true }).replace(/\r\n/g, '\n');
        let boundary: number;
        while ((boundary = pending.indexOf('\n\n')) >= 0) {
          const frame = pending.slice(0, boundary);
          pending = pending.slice(boundary + 2);
          let event = 'message';
          const data: string[] = [];
          for (const line of frame.split('\n')) {
            if (line.startsWith('event:')) event = line.slice(6).trim();
            if (line.startsWith('data:')) data.push(line.slice(5).trimStart());
          }
          if (data.length && !this.closed)
            this.dispatchEvent(new MessageEvent(event, { data: data.join('\n') }));
        }
      }
    } finally {
      reader.releaseLock();
      streams.delete(this);
    }
  }
  close() {
    this.closed = true;
    this.controller.abort();
    streams.delete(this);
  }
}

async function serverJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.method && init.method !== 'GET') headers.set('X-POS-Request', '1');
  if (init.body) headers.set('Content-Type', 'application/json');
  const response = await realRequest(path, { ...init, headers });
  const value = response.status === 204 ? null : await response.json();
  expect(response.ok, `Oracle API ${path} returned HTTP ${response.status}`).toBe(true);
  return value as T;
}

async function setNetwork(up: boolean) {
  await act(async () => {
    networkUp = up;
    window.dispatchEvent(new Event(up ? 'online' : 'offline'));
  });
}

async function signedIn() {
  const hook = renderHook(() => usePos());
  await waitFor(() => expect(hook.result.current.loading).toBe(false), { timeout: 10000 });
  await act(async () => {
    await hook.result.current.login('admin@posau.local', process.env.DEMO_ADMIN_PASSWORD ?? 'PosAuDemo!2026');
  });
  await waitFor(() => expect(hook.result.current.bootstrap?.products.length).toBeGreaterThan(0));
  // Let the hook's scheduled initial refresh complete before taking stock baselines.
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 400));
  });
  await waitFor(() => expect(hook.result.current.syncing).toBe(false), { timeout: 10000 });
  return hook;
}

function inputFor(product: Product, quantity = 1): CheckoutInput {
  const subtotal = product.price * quantity;
  const total = subtotal + Math.round((subtotal * product.taxBps) / 10000);
  return {
    items: [{ product, quantity }],
    serviceType: 'takeaway',
    tableId: null,
    customerName: 'Kiểm thử hook HTTP',
    notes: 'Dữ liệu kiểm thử tự động',
    paymentMethod: 'cash',
    cashReceived: total + 10000,
  };
}

suite('usePos + real HTTP API + PostgreSQL (DOM/IndexedDB emulation)', () => {
  beforeEach(async () => {
    networkUp = true;
    cookieJar.clear();
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => networkUp });
    vi.stubGlobal('EventSource', HttpEventSource);
    vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) => {
      if (!networkUp) return Promise.reject(new TypeError('Simulated disconnected client'));
      const path = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      return realRequest(path, init);
    });
    await getSession(); // Application initializes its real schema.
    const db = await openDB('pos-au-v1');
    await db.clear('orders');
    await db.clear('snapshots');
    await db.clear('meta');
    db.close();
  });

  afterEach(async () => {
    cleanup();
    networkUp = false;
    for (const stream of [...streams]) stream.close();
    await Promise.allSettled([...requests]);
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('authenticates, calculates a real paid receipt and updates server stock and kitchen', async () => {
    const hook = await signedIn();
    const snapshot = hook.result.current.bootstrap!;
    const product = snapshot.products.find((item) => item.active && item.sku === 'CF02')!;
    expect(product.quoteToken).not.toBe('');
    const before = product.stock;
    let receipt: Order | undefined;
    await act(async () => {
      receipt = await hook.result.current.checkout(inputFor(product, 2));
    });
    await waitFor(
      () =>
        expect(hook.result.current.localOrders.find((row) => row.id === receipt!.id)?.syncStatus).toBe(
          'synced'
        ),
      { timeout: 15000 }
    );
    const server = await serverJson<Order>(`/api/orders/${receipt!.id}`);
    expect(server.receiptNo).not.toMatch(/^TAM-/);
    expect(server.subtotal).toBe(product.price * 2);
    expect(server.change).toBe(10000);
    expect(server.status).toBe('paid');
    const current = await serverJson<Bootstrap>(`/api/bootstrap?branchId=${snapshot.branch.id}`);
    expect(current.products.find((item) => item.id === product.id)?.stock).toBe(before - 2);
    await waitFor(() =>
      expect(hook.result.current.kitchenOrders.some((order) => order.id === server.id)).toBe(true)
    );
    expect((await getOrder(server.id))?.receipt.receiptNo).toBe(server.receiptNo);
  }, 25000);

  it('keeps an offline cash sale across hook remount then syncs one order and one stock deduction', async () => {
    const first = await signedIn();
    const snapshot = first.result.current.bootstrap!;
    const product = snapshot.products.find((item) => item.active && item.sku === 'CF03')!;
    await setNetwork(false);
    await waitFor(() => expect(first.result.current.online).toBe(false));
    let receipt: Order | undefined;
    await act(async () => {
      receipt = await first.result.current.checkout(inputFor(product, 3));
    });
    const stored = await getOrder(receipt!.id);
    expect(stored?.syncStatus).toBe('pending');
    expect(stored?.draft.offline).toBe(true);
    const beforeSync = await serverJson<{ orders: Order[] }>(
      `/api/orders?branchId=${snapshot.branch.id}&limit=100`
    );
    expect(beforeSync.orders.some((order) => order.id === receipt!.id)).toBe(false);
    first.unmount();

    const restored = renderHook(() => usePos());
    await waitFor(() => expect(restored.result.current.loading).toBe(false));
    expect(restored.result.current.session?.user.id).toBe(snapshot.user.id);
    expect(restored.result.current.bootstrap?.branch.id).toBe(snapshot.branch.id);
    expect(restored.result.current.localOrders.find((row) => row.id === receipt!.id)?.draft).toEqual(
      stored!.draft
    );
    expect(restored.result.current.online).toBe(false);

    await setNetwork(true);
    await waitFor(
      () =>
        expect(restored.result.current.localOrders.find((row) => row.id === receipt!.id)?.syncStatus).toBe(
          'synced'
        ),
      { timeout: 15000 }
    );
    await act(async () => {
      await restored.result.current.syncNow();
      await restored.result.current.syncNow();
    });
    const after = await serverJson<{ orders: Order[] }>(
      `/api/orders?branchId=${snapshot.branch.id}&limit=100`
    );
    expect(after.orders.filter((order) => order.id === receipt!.id)).toHaveLength(1);
    const current = await serverJson<Bootstrap>(`/api/bootstrap?branchId=${snapshot.branch.id}`);
    expect(current.products.find((item) => item.id === product.id)?.stock).toBe(product.stock - 3);
    expect((await getOrder(receipt!.id))?.draft).toEqual(stored!.draft);
    expect((await getOrder(receipt!.id))?.receipt.receiptNo).not.toMatch(/^TAM-/);
  }, 30000);

  it('blocks offline card/logout/account switching and preserves the order when the real session expires', async () => {
    const hook = await signedIn();
    const product = hook.result.current.bootstrap!.products.find(
      (item) => item.active && item.sku === 'CF04'
    )!;
    await setNetwork(false);
    await act(async () => {
      await expect(
        hook.result.current.checkout({ ...inputFor(product), paymentMethod: 'card' })
      ).rejects.toThrow(/tiền mặt/);
    });
    let receipt: Order | undefined;
    await act(async () => {
      receipt = await hook.result.current.checkout(inputFor(product));
    });
    await act(async () => {
      await expect(hook.result.current.logout()).rejects.toThrow(/chưa đồng bộ/);
    });
    await act(async () => {
      await expect(hook.result.current.login('cashier@posau.local', 'CashierDemo!2026')).rejects.toThrow(
        /đúng tài khoản/
      );
    });

    // The server actually revokes the cookie while the simulated client is offline.
    await serverJson('/api/auth/logout', { method: 'POST', body: '{}' });
    await setNetwork(true);
    await waitFor(() => expect(hook.result.current.authRequired).toBe(true), { timeout: 15000 });
    expect((await getOrder(receipt!.id))?.syncStatus).toBe('pending');
    expect(hook.result.current.localOrders.some((row) => row.id === receipt!.id)).toBe(true);
    await act(async () => {
      await hook.result.current.login(
        'admin@posau.local',
        process.env.DEMO_ADMIN_PASSWORD ?? 'PosAuDemo!2026'
      );
    });
    await act(async () => {
      await hook.result.current.syncNow();
    });
    await waitFor(
      () =>
        expect(hook.result.current.localOrders.find((row) => row.id === receipt!.id)?.syncStatus).toBe(
          'synced'
        ),
      { timeout: 15000 }
    );
    expect(hook.result.current.authRequired).toBe(false);
    expect((await serverJson<Order>(`/api/orders/${receipt!.id}`)).status).toBe('paid');
  }, 30000);

  it('retains the original branch after an uncached offline switch and later uses each branch cache correctly', async () => {
    const hook = await signedIn();
    const original = hook.result.current.bootstrap!;
    const other = hook.result.current.session!.branches.find((branch) => branch.id !== original.branch.id)!;
    await setNetwork(false);
    await act(async () => {
      await expect(hook.result.current.selectBranch(other.id)).rejects.toThrow(/chưa được tải/);
    });
    expect(hook.result.current.bootstrap?.branch.id).toBe(original.branch.id);
    expect(hook.result.current.bootstrap?.products.map((product) => product.quoteToken)).toEqual(
      original.products.map((product) => product.quoteToken)
    );

    await setNetwork(true);
    await waitFor(() => expect(hook.result.current.syncing).toBe(false), { timeout: 15000 });
    await act(async () => {
      await hook.result.current.selectBranch(other.id);
    });
    expect(hook.result.current.bootstrap?.branch.id).toBe(other.id);
    await setNetwork(false);
    await act(async () => {
      await hook.result.current.selectBranch(original.branch.id);
    });
    expect(hook.result.current.bootstrap?.branch.id).toBe(original.branch.id);
    await act(async () => {
      await hook.result.current.selectBranch(other.id);
    });
    expect(hook.result.current.bootstrap?.branch.id).toBe(other.id);
    const product = hook.result.current.bootstrap!.products.find(
      (item) => item.active && item.sku === 'TR01'
    )!;
    let receipt: Order | undefined;
    await act(async () => {
      receipt = await hook.result.current.checkout(inputFor(product));
    });
    expect((await getOrder(receipt!.id))?.draft.branchId).toBe(other.id);
    await setNetwork(true);
    await waitFor(
      () =>
        expect(hook.result.current.localOrders.find((row) => row.id === receipt!.id)?.syncStatus).toBe(
          'synced'
        ),
      { timeout: 15000 }
    );
    expect((await serverJson<Order>(`/api/orders/${receipt!.id}`)).branchId).toBe(other.id);
  }, 30000);

  it('resolves an acknowledged inventory adjustment even when the following refresh loses the network', async () => {
    const hook = await signedIn();
    const snapshot = hook.result.current.bootstrap!;
    const product = snapshot.products.find((item) => item.active && item.sku === 'TR02')!;
    const browserFetch = globalThis.fetch;
    let adjustmentPosts = 0;
    let operationId = '';
    vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
      const response = await browserFetch(input, init);
      if (String(input) === '/api/inventory/adjust' && response.ok) {
        adjustmentPosts++;
        operationId = JSON.parse(String(init?.body)).operationId;
        // The real server has committed and sent success. Only subsequent client
        // refresh requests are interrupted, not this acknowledged response.
        networkUp = false;
      }
      return response;
    });
    await act(async () => {
      await expect(
        hook.result.current.adjustStock(product.id, 7, 'Regression: acknowledged inventory adjustment')
      ).resolves.toBeUndefined();
    });
    expect(adjustmentPosts).toBe(1);
    expect(operationId).not.toBe('');
    expect(hook.result.current.online).toBe(false);
    const current = await serverJson<Bootstrap>(`/api/bootstrap?branchId=${snapshot.branch.id}`);
    expect(current.products.find((item) => item.id === product.id)?.stock).toBe(product.stock + 7);
    const databaseUrl = process.env.TEST_DATABASE_URL;
    expect(databaseUrl && /(?:test|integration)/i.test(new URL(databaseUrl).pathname)).toBe(true);
    const db = new pg.Client({ connectionString: databaseUrl });
    await db.connect();
    try {
      const result = await db.query(
        'SELECT count(*)::int AS count, sum(delta)::int AS delta FROM stock_movements WHERE operation_id=$1',
        [operationId]
      );
      expect(result.rows[0]).toEqual({ count: 1, delta: 7 });
    } finally {
      await db.end();
    }
  }, 25000);

  it('rejects expired and other-branch cart quotes before writing a paid local order', async () => {
    const hook = await signedIn();
    const snapshot = hook.result.current.bootstrap!;
    const product = snapshot.products.find((item) => item.active && item.sku === 'CF01')!;
    const other = hook.result.current.session!.branches.find((branch) => branch.id !== snapshot.branch.id)!;
    const otherSnapshot = await serverJson<Bootstrap>(`/api/bootstrap?branchId=${other.id}`);
    const otherProduct = otherSnapshot.products.find((item) => item.id === product.id)!;
    const quote = JSON.parse(Buffer.from(product.quoteToken.split('.')[0], 'base64url').toString());
    const payload = Buffer.from(
      JSON.stringify({ ...quote, issuedAt: Date.now() - 4 * 86400000, expiresAt: Date.now() - 1000 })
    ).toString('base64url');
    expect(process.env.TEST_APP_SECRET).toBeTruthy();
    const expiredProduct = {
      ...product,
      quoteToken: `${payload}.${createHmac('sha256', process.env.TEST_APP_SECRET!).update(payload).digest('base64url')}`,
    };
    await setNetwork(false);
    const insertion = vi.spyOn(storage, 'insertOrder');
    await act(async () => {
      await expect(hook.result.current.checkout(inputFor(expiredProduct))).rejects.toThrow(/hết hạn/);
    });
    await act(async () => {
      await expect(hook.result.current.checkout(inputFor(otherProduct))).rejects.toThrow(/chi nhánh khác/);
    });
    expect(insertion).not.toHaveBeenCalled();
    expect(await storage.ownerOrders(hook.result.current.session!)).toHaveLength(0);
  }, 25000);

  it('returns the already-saved receipt after a local read error instead of reporting a failed new checkout', async () => {
    const hook = await signedIn();
    const snapshot = hook.result.current.bootstrap!;
    const product = snapshot.products.find((item) => item.active && item.sku === 'TR03')!;
    await setNetwork(false);
    const insertion = vi.spyOn(storage, 'insertOrder');
    const read = vi
      .spyOn(storage, 'getOrder')
      .mockRejectedValueOnce(new Error('Injected local receipt read failure after durable insert'));
    let receipt: Order | undefined;
    await act(async () => {
      receipt = await hook.result.current.checkout(inputFor(product));
    });
    expect(receipt?.receiptNo).toMatch(/^TAM-/);
    expect(insertion).toHaveBeenCalledTimes(1);
    expect(hook.result.current.error).toContain('đã lưu trên máy');
    read.mockRestore();
    const persisted = await getOrder(receipt!.id);
    expect(persisted?.receipt).toEqual(receipt);
    expect(persisted?.syncStatus).toBe('pending');
    expect(await storage.ownerOrders(hook.result.current.session!)).toHaveLength(1);
    await setNetwork(true);
    await waitFor(
      () =>
        expect(hook.result.current.localOrders.find((row) => row.id === receipt!.id)?.syncStatus).toBe(
          'synced'
        ),
      { timeout: 15000 }
    );
    const server = await serverJson<{ orders: Order[] }>(
      `/api/orders?branchId=${snapshot.branch.id}&limit=100`
    );
    expect(server.orders.filter((row) => row.id === receipt!.id)).toHaveLength(1);
    expect(insertion).toHaveBeenCalledTimes(1);
  }, 30000);
});
