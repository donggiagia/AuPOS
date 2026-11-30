/** Run against a disposable, migrated + demo-seeded PostgreSQL database only.
 * TEST_DATABASE_URL=postgresql://.../pos_au_integration \
 * API_BASE_URL=http://localhost:3101 SECOND_API_URL=http://localhost:3102 \
 * TEST_APP_SECRET=<the isolated API secret> node --test tests/api.integration.mjs
 */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID, createHmac, createHash } from 'node:crypto';
import pg from 'pg';
import { readFile } from 'node:fs/promises';

const base = process.env.API_BASE_URL ?? 'http://localhost:3101';
const secondBase = process.env.SECOND_API_URL;
const databaseUrl = process.env.TEST_DATABASE_URL;
if (!databaseUrl || !new URL(databaseUrl).pathname.match(/(?:test|integration)/i)) {
  throw new Error('Provide TEST_DATABASE_URL pointing to a disposable test/integration database.');
}
const db = new pg.Pool({ connectionString: databaseUrl, max: 5 });
let admin, cashier, branch, otherBranch, bootstrap, product;
const issued = [];

async function request(
  path,
  { cookie, method = 'GET', body, origin, writeHeader = true, target = base, acceptLanguage } = {}
) {
  const headers = { Accept: 'application/json' };
  if (acceptLanguage) headers['Accept-Language'] = acceptLanguage;
  if (cookie) headers.Cookie = cookie;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (method !== 'GET' && writeHeader) headers['X-POS-Request'] = '1';
  if (origin) headers.Origin = origin;
  const response = await fetch(`${target}/api${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  const raw = await response.text();
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    data = raw;
  }
  return { status: response.status, data, headers: response.headers };
}

async function login(email, password) {
  const result = await request('/auth/login', { method: 'POST', body: { email, password } });
  assert.equal(result.status, 200, JSON.stringify(result.data));
  return {
    ...result.data,
    cookie: result.headers.get('set-cookie').split(';')[0],
    rawCookie: result.headers.get('set-cookie'),
  };
}
async function stock(branchId = branch.id, productId = product.id) {
  const r = await db.query('SELECT quantity FROM inventory WHERE branch_id=$1 AND product_id=$2', [
    branchId,
    productId,
  ]);
  return Number(r.rows[0].quantity);
}
function draft(overrides = {}) {
  return {
    id: randomUUID(),
    deviceId: 'integration-register',
    currency: bootstrap.currency,
    branchId: branch.id,
    createdAt: new Date().toISOString(),
    serviceType: 'takeaway',
    tableId: null,
    customerName: 'Kiểm thử tích hợp',
    notes: 'Isolated automated test',
    paymentMethod: 'cash',
    cashReceived: 10000000,
    items: [{ productId: product.id, quantity: 1, quoteToken: product.quoteToken }],
    offline: false,
    ...overrides,
  };
}
async function submit(input = draft(), cookie = admin.cookie, target = base) {
  const result = await request('/orders', { cookie, method: 'POST', body: input, target });
  if (result.status < 300 && !issued.includes(input.id)) issued.push(input.id);
  return result;
}
function okay(result, expected = 200) {
  assert.equal(result.status, expected, JSON.stringify(result.data));
}

before(async () => {
  const version = await db.query('SHOW server_version');
  assert.match(version.rows[0].server_version, /^1[7-9]\./);
  admin = await login(
    process.env.TEST_ADMIN_EMAIL ?? 'admin@posau.local',
    process.env.TEST_ADMIN_PASSWORD ?? 'PosAuDemo!2026'
  );
  cashier = await login('cashier@posau.local', process.env.TEST_CASHIER_PASSWORD ?? 'CashierDemo!2026');
  branch = admin.branches.find((x) => cashier.branches.some((y) => y.id === x.id));
  otherBranch = admin.branches.find((x) => x.id !== branch.id);
  assert.ok(branch && otherBranch, 'Demo seed must contain two accessible branches.');
  const result = await request(`/bootstrap?branchId=${branch.id}`, { cookie: admin.cookie });
  okay(result);
  bootstrap = result.data;
  product = bootstrap.products.find((x) => x.active);
  assert.ok(product?.quoteToken);
});

after(async () => {
  // Retain receipts and audit evidence in this disposable database; never delete financial records.
  await db.end();
});

test('authentication cookie is HttpOnly and SameSite; anonymous access denied', async () => {
  assert.match(admin.rawCookie, /HttpOnly/i);
  assert.match(admin.rawCookie, /SameSite=Strict/i);
  okay(await request('/auth/me'), 401);
  okay(await request('/auth/me', { cookie: admin.cookie }));
});

test('CSRF guard rejects missing application header and hostile Origin', async () => {
  okay(
    await request('/auth/login', {
      method: 'POST',
      body: { email: 'admin@posau.local', password: 'PosAuDemo!2026' },
      writeHeader: false,
    }),
    403
  );
  okay(
    await request('/orders', {
      cookie: admin.cookie,
      method: 'POST',
      body: draft(),
      origin: 'https://untrusted.example',
    }),
    403
  );
});

test('cashier cannot read, report, subscribe to or sell in another branch', async () => {
  for (const path of [
    `/bootstrap?branchId=${otherBranch.id}`,
    `/orders?branchId=${otherBranch.id}`,
    `/kitchen?branchId=${otherBranch.id}`,
    `/dashboard?branchId=${otherBranch.id}`,
    `/events?branchId=${otherBranch.id}`,
  ]) {
    okay(await request(path, { cookie: cashier.cookie }), 403);
  }
  okay(await submit(draft({ branchId: otherBranch.id }), cashier.cookie), 403);
});

test('cashier cannot mutate product catalog or inventory', async () => {
  okay(
    await request(`/products/${product.id}`, {
      cookie: cashier.cookie,
      method: 'PATCH',
      body: {
        sku: product.sku,
        name: product.name,
        category: product.category,
        price: product.price,
        taxBps: product.taxBps,
        emoji: product.emoji,
        color: product.color,
        active: true,
        expectedVersion: product.version,
      },
    }),
    403
  );
  okay(
    await request('/inventory/adjust', {
      cookie: cashier.cookie,
      method: 'POST',
      body: {
        branchId: branch.id,
        productId: product.id,
        delta: 1,
        reason: 'Forbidden adjustment',
        operationId: randomUUID(),
      },
    }),
    403
  );
});

test('tampering with signed unit price is rejected without order or stock changes', async () => {
  const beforeStock = await stock();
  const [encoded, signature] = product.quoteToken.split('.');
  const decoded = JSON.parse(Buffer.from(encoded, 'base64url').toString());
  decoded.price = 1;
  const token = Buffer.from(JSON.stringify(decoded)).toString('base64url') + '.' + signature;
  const input = draft({ items: [{ productId: product.id, quantity: 1, quoteToken: token }] });
  const result = await submit(input);
  assert.ok(result.status >= 400 && result.status < 500);
  assert.equal(await stock(), beforeStock);
  assert.equal(
    (await db.query('SELECT count(*)::int AS count FROM orders WHERE id=$1', [input.id])).rows[0].count,
    0
  );
});

test('price quote is bound to user and branch', async () => {
  const crossUser = await submit(draft(), cashier.cookie);
  assert.ok(crossUser.status >= 400 && crossUser.status < 500);
  const crossBranch = await submit(draft({ branchId: otherBranch.id }));
  assert.ok(crossBranch.status >= 400 && crossBranch.status < 500);
});

test('server computes authoritative total, tax and change', async () => {
  const result = await submit(
    draft({ items: [{ productId: product.id, quantity: 3, quoteToken: product.quoteToken }] })
  );
  assert.ok(result.status === 200 || result.status === 201, JSON.stringify(result.data));
  const subtotal = product.price * 3;
  assert.equal(result.data.order.subtotal, subtotal);
  assert.equal(result.data.order.tax, Math.round((subtotal * product.taxBps) / 10000));
  assert.equal(result.data.order.total, result.data.order.subtotal + result.data.order.tax);
  assert.equal(result.data.order.change, 10000000 - result.data.order.total);
});

test('same UUID retry returns same receipt and decrements inventory once', async () => {
  const input = draft();
  const beforeStock = await stock();
  const a = await submit(input);
  const b = await submit(input);
  assert.ok(a.status < 300);
  okay(b);
  assert.equal(b.data.duplicate, true);
  assert.equal(a.data.order.receiptNo, b.data.order.receiptNo);
  assert.equal(await stock(), beforeStock - 1);
  assert.equal(
    (await db.query('SELECT count(*)::int AS count FROM stock_movements WHERE order_id=$1', [input.id]))
      .rows[0].count,
    1
  );
});

test('same UUID with changed payload is a conflict and does not change stock', async () => {
  const input = draft();
  const a = await submit(input);
  assert.ok(a.status < 300);
  const beforeStock = await stock();
  okay(await submit({ ...input, notes: 'Changed after sending' }), 409);
  assert.equal(await stock(), beforeStock);
});

test('concurrent retries commit exactly one receipt and inventory movement', async () => {
  const input = draft();
  const beforeStock = await stock();
  const responses = await Promise.all(Array.from({ length: 10 }, () => submit(input)));
  assert.ok(
    responses.every((x) => x.status < 300),
    JSON.stringify(responses)
  );
  assert.equal(new Set(responses.map((x) => x.data.order.receiptNo)).size, 1);
  assert.equal(responses.filter((x) => !x.data.duplicate).length, 1);
  assert.equal(await stock(), beforeStock - 1);
});

test('concurrent independent orders apply all inventory deltas without lost updates', async () => {
  const beforeStock = await stock();
  const responses = await Promise.all(
    Array.from({ length: 6 }, () =>
      submit(
        draft({
          items: [{ productId: product.id, quantity: 2, quoteToken: product.quoteToken }],
        })
      )
    )
  );
  assert.ok(
    responses.every((x) => x.status < 300),
    JSON.stringify(responses)
  );
  assert.equal(await stock(), beforeStock - 12);
});

test('paid offline sale is retained even if aggregate stock becomes negative', async () => {
  const beforeStock = await stock();
  const input = draft({
    offline: true,
    items: [{ productId: product.id, quantity: 999, quoteToken: product.quoteToken }],
    cashReceived: 1000000000,
  });
  const result = await submit(input);
  assert.ok(result.status < 300, JSON.stringify(result.data));
  assert.equal(await stock(), beforeStock - 999);
  assert.ok(result.data.stockWarnings.length > 0);
  const voided = await request(`/orders/${input.id}/void`, {
    cookie: admin.cookie,
    method: 'POST',
    body: { reason: 'Khôi phục tồn sau kiểm thử', expectedVersion: result.data.order.version },
  });
  okay(voided);
  assert.equal(await stock(), beforeStock);
});

test('sync batch isolates invalid orders and accepts valid orders', async () => {
  const good = draft({ offline: true });
  const bad = draft({ offline: true });
  bad.items[0].quoteToken = 'tampered-invalid-quote-string';
  const result = await request('/sync', {
    cookie: admin.cookie,
    method: 'POST',
    body: { orders: [bad, good] },
  });
  okay(result);
  assert.equal(result.data.results.length, 2);
  assert.equal(result.data.results.find((x) => x.id === bad.id).status, 'rejected');
  assert.equal(result.data.results.find((x) => x.id === good.id).status, 'accepted');
  issued.push(good.id);
});

test('kitchen optimistic concurrency rejects stale update; cashier cannot void', async () => {
  const a = await submit();
  assert.ok(a.status < 300);
  const order = a.data.order;
  const update = await request(`/orders/${order.id}/kitchen`, {
    cookie: admin.cookie,
    method: 'PATCH',
    body: { status: 'preparing', expectedVersion: order.version },
  });
  okay(update);
  assert.equal(update.data.kitchenStatus, 'preparing');
  okay(
    await request(`/orders/${order.id}/kitchen`, {
      cookie: admin.cookie,
      method: 'PATCH',
      body: { status: 'ready', expectedVersion: order.version },
    }),
    409
  );
  okay(
    await request(`/orders/${order.id}/void`, {
      cookie: cashier.cookie,
      method: 'POST',
      body: { reason: 'Forbidden', expectedVersion: update.data.version },
    }),
    403
  );
});

test('concurrent voids restore inventory exactly once', async () => {
  const a = await submit();
  assert.ok(a.status < 300);
  const order = a.data.order;
  const beforeStock = await stock();
  const responses = await Promise.all(
    Array.from({ length: 6 }, () =>
      request(`/orders/${order.id}/void`, {
        cookie: admin.cookie,
        method: 'POST',
        body: { reason: 'Duplicate void race', expectedVersion: order.version },
      })
    )
  );
  assert.equal(responses.filter((x) => x.status === 200).length, 1, JSON.stringify(responses));
  assert.ok(responses.filter((x) => x.status !== 200).every((x) => x.status === 409));
  assert.equal(await stock(), beforeStock + 1);
});

test('inventory adjustment is idempotent and refuses token reuse with changed quantity', async () => {
  const beforeStock = await stock();
  const body = {
    branchId: branch.id,
    productId: product.id,
    delta: 7,
    reason: 'Integration adjustment',
    operationId: randomUUID(),
  };
  const responses = await Promise.all(
    Array.from({ length: 6 }, () =>
      request('/inventory/adjust', { cookie: admin.cookie, method: 'POST', body })
    )
  );
  assert.ok(
    responses.every((x) => x.status === 200),
    JSON.stringify(responses)
  );
  assert.equal(await stock(), beforeStock + 7);
  okay(
    await request('/inventory/adjust', { cookie: admin.cookie, method: 'POST', body: { ...body, delta: 9 } }),
    409
  );
  assert.equal(await stock(), beforeStock + 7);
});

test('catalog uses version checks while valid old signed prices remain billable', async () => {
  const input = {
    sku: `QA_${randomUUID().slice(0, 8)}`,
    name: 'Món kiểm thử giá',
    category: 'QA',
    price: 23000,
    taxBps: 800,
    emoji: '☕',
    color: '#f3eadb',
    active: true,
  };
  const created = await request('/products', { cookie: admin.cookie, method: 'POST', body: input });
  assert.ok(created.status === 200 || created.status === 201, JSON.stringify(created.data));
  const fresh = await request(`/bootstrap?branchId=${branch.id}`, { cookie: admin.cookie });
  okay(fresh);
  const old = fresh.data.products.find((x) => x.id === created.data.id);
  assert.ok(old);
  okay(
    await request(`/products/${old.id}`, {
      cookie: admin.cookie,
      method: 'PATCH',
      body: { ...input, price: 27000, expectedVersion: old.version },
    })
  );
  okay(
    await request(`/products/${old.id}`, {
      cookie: admin.cookie,
      method: 'PATCH',
      body: { ...input, price: 99000, expectedVersion: old.version },
    }),
    409
  );
  const order = await submit(
    draft({ items: [{ productId: old.id, quantity: 1, quoteToken: old.quoteToken }] })
  );
  assert.ok(order.status < 300, JSON.stringify(order.data));
  assert.equal(order.data.order.subtotal, 23000);
});

test('keyset pagination has no duplicate IDs across pages; invalid cursor is rejected', async () => {
  const page1 = await request(`/orders?branchId=${branch.id}&limit=3`, { cookie: admin.cookie });
  okay(page1);
  assert.equal(page1.data.orders.length, 3);
  assert.ok(page1.data.nextCursor);
  const page2 = await request(
    `/orders?branchId=${branch.id}&limit=3&cursor=${encodeURIComponent(page1.data.nextCursor)}`,
    { cookie: admin.cookie }
  );
  okay(page2);
  const ids = [...page1.data.orders, ...page2.data.orders].map((x) => x.id);
  assert.equal(new Set(ids).size, ids.length);
  const malformed = await request(`/orders?branchId=${branch.id}&cursor=invalid`, { cookie: admin.cookie });
  assert.ok(malformed.status >= 400 && malformed.status < 500);
});

test('kitchen retains oldest active tickets behind more than 50 newer served orders, with complete pagination', async () => {
  const fresh = await request(`/bootstrap?branchId=${otherBranch.id}`, { cookie: admin.cookie });
  okay(fresh);
  const ownProduct = fresh.data.products.find((x) => x.id === product.id);
  const otherDraft = () =>
    draft({
      branchId: otherBranch.id,
      items: [{ productId: product.id, quantity: 1, quoteToken: ownProduct.quoteToken }],
    });
  const oldest = await submit(otherDraft());
  assert.ok(oldest.status < 300);
  const later = [];
  for (let batch = 0; batch < 11; batch++) {
    const responses = await Promise.all(Array.from({ length: 5 }, () => submit(otherDraft())));
    assert.ok(
      responses.every((x) => x.status < 300),
      JSON.stringify(responses)
    );
    later.push(...responses.map((x) => x.data.order.id));
  }
  // Fixture setup represents 55 newer orders already completed by kitchen staff.
  await db.query("UPDATE orders SET kitchen_status='served' WHERE id=ANY($1::uuid[])", [later]);
  const latest = await request(`/orders?branchId=${otherBranch.id}&limit=50`, { cookie: admin.cookie });
  okay(latest);
  assert.equal(
    latest.data.orders.some((x) => x.id === oldest.data.order.id),
    false
  );
  const activeIds = [oldest.data.order.id];
  for (let index = 0; index < 3; index++) {
    const next = await submit(otherDraft());
    assert.ok(next.status < 300);
    activeIds.push(next.data.order.id);
  }
  const first = await request(`/kitchen?branchId=${otherBranch.id}&limit=2`, { cookie: admin.cookie });
  okay(first);
  assert.equal(first.data.orders[0].id, oldest.data.order.id);
  assert.ok(first.data.nextCursor);
  const second = await request(
    `/kitchen?branchId=${otherBranch.id}&limit=2&cursor=${encodeURIComponent(first.data.nextCursor)}`,
    { cookie: admin.cookie }
  );
  okay(second);
  const combined = [...first.data.orders, ...second.data.orders];
  assert.deepEqual(
    combined.map((x) => x.id),
    activeIds
  );
  assert.ok(combined.every((x) => x.status === 'paid' && x.kitchenStatus !== 'served'));
  assert.equal(second.data.nextCursor, null);
});

test('dashboard totals reconcile to committed, non-voided orders for Vietnamese business date', async () => {
  const result = await request(`/dashboard?branchId=${branch.id}`, { cookie: admin.cookie });
  okay(result);
  const expected = await db.query(
    `SELECT COALESCE(sum(total),0)::text AS sales, count(*)::int AS count FROM orders
    WHERE branch_id=$1 AND status='paid' AND (received_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date=(now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date`,
    [branch.id]
  );
  assert.equal(result.data.sales, Number(expected.rows[0].sales));
  assert.equal(result.data.totalOrders, expected.rows[0].count);
});

test('tenant isolation excludes foreign products and refuses writes or inventory adjustment', async () => {
  const tenantId = randomUUID(),
    productId = randomUUID();
  await db.query('INSERT INTO tenants(id,name) VALUES($1,$2)', [tenantId, 'Isolated second tenant']);
  await db.query('INSERT INTO products(id,tenant_id,sku,name,category,price) VALUES($1,$2,$3,$4,$5,$6)', [
    productId,
    tenantId,
    'FOREIGN',
    'Foreign tenant product',
    'Private',
    1000,
  ]);
  try {
    const fresh = await request(`/bootstrap?branchId=${branch.id}`, { cookie: admin.cookie });
    okay(fresh);
    assert.equal(
      fresh.data.products.some((x) => x.id === productId),
      false
    );
    okay(
      await request(`/products/${productId}`, {
        cookie: admin.cookie,
        method: 'PATCH',
        body: {
          sku: 'FOREIGN',
          name: 'Unauthorized change',
          category: 'Private',
          price: 1,
          taxBps: 0,
          emoji: '☕',
          color: '#f3eadb',
          active: true,
          expectedVersion: 1,
        },
      }),
      409
    );
    okay(
      await request('/inventory/adjust', {
        cookie: admin.cookie,
        method: 'POST',
        body: {
          branchId: branch.id,
          productId,
          delta: 1,
          reason: 'Cross tenant attempt',
          operationId: randomUUID(),
        },
      }),
      404
    );
    assert.equal(
      (await db.query('SELECT price FROM products WHERE id=$1', [productId])).rows[0].price,
      '1000'
    );
  } finally {
    await db.query('DELETE FROM products WHERE id=$1', [productId]);
    await db.query('DELETE FROM tenants WHERE id=$1', [tenantId]);
  }
});

test('expired authentication refuses sync, then same user can log in and submit the original draft', async () => {
  const session = await login('cashier@posau.local', 'CashierDemo!2026');
  const fresh = await request(`/bootstrap?branchId=${branch.id}`, { cookie: session.cookie });
  okay(fresh);
  const ownProduct = fresh.data.products.find((x) => x.id === product.id);
  const input = draft({
    offline: true,
    items: [{ productId: product.id, quantity: 1, quoteToken: ownProduct.quoteToken }],
  });
  const token = session.cookie.slice(session.cookie.indexOf('=') + 1);
  await db.query("UPDATE sessions SET expires_at=now()-interval '1 second' WHERE token_hash=$1", [
    createHash('sha256').update(token).digest('hex'),
  ]);
  okay(await request('/sync', { cookie: session.cookie, method: 'POST', body: { orders: [input] } }), 401);
  assert.equal(
    (await db.query('SELECT count(*)::int AS count FROM orders WHERE id=$1', [input.id])).rows[0].count,
    0
  );
  const renewed = await login('cashier@posau.local', 'CashierDemo!2026');
  const result = await request('/sync', {
    cookie: renewed.cookie,
    method: 'POST',
    body: { orders: [input] },
  });
  okay(result);
  assert.equal(result.data.results[0].status, 'accepted');
});

test(
  'acknowledged order can retry after price quote expires; unacknowledged expired quote is rejected',
  { skip: !process.env.TEST_APP_SECRET },
  async () => {
    const quote = JSON.parse(Buffer.from(product.quoteToken.split('.')[0], 'base64url').toString());
    quote.expiresAt = Date.now() + 2500;
    const encoded = Buffer.from(JSON.stringify(quote)).toString('base64url');
    const token =
      encoded + '.' + createHmac('sha256', process.env.TEST_APP_SECRET).update(encoded).digest('base64url');
    const input = draft({ items: [{ productId: product.id, quantity: 1, quoteToken: token }] });
    const first = await submit(input);
    assert.ok(first.status < 300, JSON.stringify(first.data));
    await new Promise((resolve) => setTimeout(resolve, 2700));
    const retry = await submit(input);
    okay(retry);
    assert.equal(retry.data.duplicate, true);
    okay(await submit({ ...input, id: randomUUID() }), 409);
  }
);

test(
  'manager reconciliation approves expired authentic offline draft and preserves its idempotency identity',
  { skip: !process.env.TEST_APP_SECRET },
  async () => {
    const session = await login('cashier@posau.local', 'CashierDemo!2026');
    const fresh = await request(`/bootstrap?branchId=${branch.id}`, { cookie: session.cookie });
    okay(fresh);
    const ownProduct = fresh.data.products.find((x) => x.id === product.id);
    const quote = JSON.parse(Buffer.from(ownProduct.quoteToken.split('.')[0], 'base64url').toString());
    quote.issuedAt = Date.now() - 97 * 3600000;
    quote.expiresAt = Date.now() - 25 * 3600000;
    const encoded = Buffer.from(JSON.stringify(quote)).toString('base64url');
    const quoteToken =
      encoded + '.' + createHmac('sha256', process.env.TEST_APP_SECRET).update(encoded).digest('base64url');
    const input = draft({
      offline: true,
      createdAt: new Date(Date.now() - 96 * 3600000).toISOString(),
      items: [{ productId: product.id, quantity: 1, quoteToken }],
    });
    const beforeStock = await stock();
    const rejected = await request('/sync', {
      cookie: session.cookie,
      method: 'POST',
      body: { orders: [input] },
    });
    okay(rejected);
    assert.equal(rejected.data.results[0].status, 'rejected');
    const body = {
      draft: input,
      managerEmail: 'manager@posau.local',
      managerPassword: 'ManagerDemo!2026',
      reason: 'Đối soát tiền mặt và hóa đơn gốc sau mất mạng 4 ngày.',
    };
    const wrongPassword = await request('/orders/reconcile', {
      cookie: session.cookie,
      method: 'POST',
      body: { ...body, managerPassword: 'IncorrectPassword' },
    });
    assert.ok(wrongPassword.status >= 400 && wrongPassword.status < 500, JSON.stringify(wrongPassword.data));
    const wrongRole = await request('/orders/reconcile', {
      cookie: session.cookie,
      method: 'POST',
      body: { ...body, managerEmail: 'cashier@posau.local', managerPassword: 'CashierDemo!2026' },
    });
    assert.ok(wrongRole.status >= 400 && wrongRole.status < 500, JSON.stringify(wrongRole.data));
    assert.equal(await stock(), beforeStock);
    const approved = await request('/orders/reconcile', { cookie: session.cookie, method: 'POST', body });
    assert.ok(approved.status === 200 || approved.status === 201, JSON.stringify(approved.data));
    const receipt = approved.data.order ?? approved.data;
    assert.equal(receipt.id, input.id);
    assert.equal(await stock(), beforeStock - 1);
    const repeated = await request('/sync', {
      cookie: session.cookie,
      method: 'POST',
      body: { orders: [input] },
    });
    okay(repeated);
    assert.equal(repeated.data.results[0].status, 'accepted');
    assert.equal(repeated.data.results[0].order.receiptNo, receipt.receiptNo);
    assert.equal(await stock(), beforeStock - 1);
    const audit = await db.query(
      "SELECT count(*)::int AS count FROM audit_logs WHERE entity_id=$1 AND action LIKE '%reconcil%'",
      [input.id]
    );
    assert.ok(audit.rows[0].count > 0, 'Manager override needs an audit entry.');
  }
);

test(
  'manager approval cannot bypass quote signature validation or its branch authorization',
  { skip: !process.env.TEST_APP_SECRET },
  async () => {
    const input = draft({ offline: true });
    input.items[0].quoteToken = 'tampered-signature-even-with-manager-approval';
    const beforeStock = await stock();
    const body = {
      draft: input,
      managerEmail: 'manager@posau.local',
      managerPassword: 'ManagerDemo!2026',
      reason: 'Validation safety test only.',
    };
    const rejected = await request('/orders/reconcile', { cookie: admin.cookie, method: 'POST', body });
    assert.ok(rejected.status >= 400 && rejected.status < 500, JSON.stringify(rejected.data));
    assert.equal(await stock(), beforeStock);
    const membership = await db.query(
      "SELECT m.* FROM memberships m JOIN users u ON u.id=m.user_id WHERE u.email='manager@posau.local' AND m.branch_id=$1",
      [branch.id]
    );
    const saved = membership.rows[0];
    assert.ok(saved);
    await db.query('DELETE FROM memberships WHERE user_id=$1 AND branch_id=$2', [
      saved.user_id,
      saved.branch_id,
    ]);
    try {
      const noBranch = await request('/orders/reconcile', {
        cookie: admin.cookie,
        method: 'POST',
        body: { ...body, draft: draft() },
      });
      assert.ok(noBranch.status === 403 || noBranch.status === 401, JSON.stringify(noBranch.data));
      assert.equal(await stock(), beforeStock);
    } finally {
      await db.query('INSERT INTO memberships(user_id,branch_id,tenant_id) VALUES($1,$2,$3)', [
        saved.user_id,
        saved.branch_id,
        saved.tenant_id,
      ]);
    }
  }
);

test(
  'commits in a second API instance notify first-instance authenticated SSE clients',
  { skip: !secondBase, timeout: 15000 },
  async () => {
    const controller = new AbortController();
    let reader;
    try {
      const stream = await fetch(`${base}/api/events?branchId=${branch.id}`, {
        headers: { Cookie: admin.cookie },
        signal: controller.signal,
      });
      assert.equal(stream.status, 200);
      assert.match(stream.headers.get('content-type'), /text\/event-stream/);
      reader = stream.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      const event = (async () => {
        while (true) {
          const chunk = await reader.read();
          if (chunk.done) throw new Error('SSE disconnected early');
          buffer += decoder.decode(chunk.value, { stream: true });
          if (/event: ?change/.test(buffer)) return buffer;
        }
      })();
      const result = await submit(draft(), admin.cookie, secondBase);
      assert.ok(result.status < 300, JSON.stringify(result.data));
      const received = await Promise.race([
        event,
        new Promise((_, reject) => setTimeout(() => reject(new Error('No cross-instance SSE event')), 6000)),
      ]);
      assert.match(received, new RegExp(branch.id));
    } finally {
      controller.abort();
      await reader?.cancel().catch(() => {});
    }
  }
);

test('SSE connection closes after session is revoked', { timeout: 20000 }, async () => {
  const session = await login('cashier@posau.local', 'CashierDemo!2026');
  const controller = new AbortController();
  let reader;
  const timeout = setTimeout(() => controller.abort(), 18000);
  try {
    const response = await fetch(`${base}/api/events?branchId=${branch.id}`, {
      headers: { Cookie: session.cookie },
      signal: controller.signal,
    });
    assert.equal(response.status, 200);
    reader = response.body.getReader();
    await reader.read(); // Initial ready event confirms subscription before revoking.
    const token = session.cookie.slice(session.cookie.indexOf('=') + 1);
    await db.query('DELETE FROM sessions WHERE token_hash=$1', [
      createHash('sha256').update(token).digest('hex'),
    ]);
    while (!(await reader.read()).done) {
      /* Heartbeat may race revocation; eventual close is required. */
    }
  } finally {
    clearTimeout(timeout);
    controller.abort();
    await reader?.cancel().catch(() => {});
  }
});

test('language negotiation localizes HTTP errors and keeps their canonical identity', async () => {
  const vi = await request('/auth/me', { acceptLanguage: 'vi' });
  const en = await request('/auth/me', { acceptLanguage: 'en-US' });
  const zh = await request('/auth/me', { acceptLanguage: 'en-US;q=0.2, zh-CN;q=0.9' });
  const fallback = await request('/auth/me', { acceptLanguage: 'fr-FR' });
  for (const result of [vi, en, zh, fallback]) okay(result, 401);
  assert.equal(en.headers.get('content-language'), 'en');
  assert.equal(zh.headers.get('content-language'), 'zh-CN');
  assert.equal(fallback.headers.get('content-language'), 'en');
  assert.match(en.headers.get('vary') ?? '', /Accept-Language/i);
  assert.equal(en.data.error.code, vi.data.error.code);
  assert.equal(zh.data.error.code, vi.data.error.code);
  assert.equal(en.data.error.messageKey, vi.data.error.messageKey);
  assert.equal(zh.data.error.messageKey, vi.data.error.messageKey);
  assert.equal(typeof en.data.error.messageKey, 'string');
  assert.notEqual(en.data.error.message, vi.data.error.message);
  assert.match(zh.data.error.message, /[\u4e00-\u9fff]/);
  assert.equal(fallback.data.error.message, en.data.error.message);
});

test('validation and per-order sync failures are localized without changing error codes', async () => {
  const invalidLogin = await request('/auth/login', {
    method: 'POST',
    acceptLanguage: 'zh-CN',
    body: { email: 'not-an-email', password: 'x' },
  });
  okay(invalidLogin, 400);
  assert.equal(invalidLogin.data.error.code, 'VALIDATION');
  assert.match(invalidLogin.data.error.message, /[\u4e00-\u9fff]/);
  assert.doesNotMatch(invalidLogin.data.error.message, /expected|undefined|invalid_type/i);
  const invalidDraft = { id: randomUUID() };
  const en = await request('/sync', {
    cookie: admin.cookie,
    method: 'POST',
    acceptLanguage: 'en',
    body: { orders: [invalidDraft] },
  });
  const zh = await request('/sync', {
    cookie: admin.cookie,
    method: 'POST',
    acceptLanguage: 'zh',
    body: { orders: [invalidDraft] },
  });
  okay(en);
  okay(zh);
  assert.equal(en.data.results[0].status, 'rejected');
  assert.equal(en.data.results[0].code, 'VALIDATION');
  assert.equal(zh.data.results[0].code, 'VALIDATION');
  assert.equal(en.data.results[0].messageKey, zh.data.results[0].messageKey);
  assert.notEqual(en.data.results[0].message, zh.data.results[0].message);
  assert.match(zh.data.results[0].message, /[\u4e00-\u9fff]/);
  assert.equal(
    (await db.query('SELECT count(*)::int n FROM orders WHERE id=$1', [invalidDraft.id])).rows[0].n,
    0
  );
});

test('changing interface language between retries preserves signed order and one stock debit', async () => {
  const input = draft({ customerName: '客人 / Khách gốc', notes: 'Keep original note — 不翻译' });
  const original = JSON.stringify(input);
  const before = await stock();
  const created = await request('/orders', {
    cookie: admin.cookie,
    method: 'POST',
    body: input,
    acceptLanguage: 'en',
  });
  okay(created, 201);
  const retried = await request('/orders', {
    cookie: admin.cookie,
    method: 'POST',
    body: input,
    acceptLanguage: 'zh-CN',
  });
  okay(retried);
  assert.equal(retried.data.duplicate, true);
  assert.deepEqual(retried.data.order, created.data.order);
  assert.equal(created.data.order.items[0].name, product.name);
  assert.equal(created.data.order.notes, input.notes);
  assert.equal(created.data.order.customerName, input.customerName);
  assert.equal(JSON.stringify(input), original);
  assert.equal(await stock(), before - 1);
  assert.equal(
    (
      await db.query("SELECT count(*)::int n FROM stock_movements WHERE order_id=$1 AND reason='sale'", [
        input.id,
      ])
    ).rows[0].n,
    1
  );
});

test('new demo business uses AUD cents and every signed quote identifies its currency', async () => {
  assert.equal(bootstrap.currency, 'AUD');
  assert.ok(bootstrap.products.every((p) => Number.isInteger(p.price) && p.price > 0 && p.price < 1000));
  const quote = JSON.parse(Buffer.from(product.quoteToken.split('.')[0], 'base64url').toString());
  assert.equal(quote.currency, 'AUD');
  assert.equal(quote.price, product.price);
});

test('AUD cents survive taxation, payment, PostgreSQL persistence and replay', async () => {
  const created = await request('/products', {
    cookie: admin.cookie,
    method: 'POST',
    body: {
      sku: 'CENT-' + randomUUID().slice(0, 8),
      name: 'Cent accuracy test',
      category: 'Test',
      price: 105,
      taxBps: 1000,
      emoji: '☕',
      color: '#ffffff',
      active: true,
    },
  });
  okay(created, 201);
  const menu = await request(`/bootstrap?branchId=${branch.id}`, { cookie: admin.cookie });
  const coffee = menu.data.products.find((p) => p.id === created.data.id);
  const input = draft({
    cashReceived: 300,
    items: [{ productId: coffee.id, quantity: 2, quoteToken: coffee.quoteToken }],
  });
  const result = await submit(input);
  okay(result, 201);
  assert.equal(result.data.order.currency, 'AUD');
  assert.equal(result.data.order.subtotal, 210);
  assert.equal(result.data.order.tax, 21);
  assert.equal(result.data.order.total, 231);
  assert.equal(result.data.order.change, 69);
  const stored = (await db.query('SELECT currency,total,cash_received FROM orders WHERE id=$1', [input.id]))
    .rows[0];
  assert.deepEqual(stored, { currency: 'AUD', total: '231', cash_received: '300' });
  const replay = await submit(input);
  okay(replay);
  assert.equal(replay.data.duplicate, true);
  assert.equal(await stock(branch.id, coffee.id), -2);
});

test('AUD tenant rejects absent or mismatched currency before changing stock', async () => {
  const beforeStock = await stock();
  const legacy = draft();
  delete legacy.currency;
  for (const input of [legacy, draft({ currency: 'VND' })]) {
    const rejected = await submit(input);
    okay(rejected, 409);
    assert.equal(rejected.data.error.code, 'CURRENCY_MISMATCH');
    assert.equal(await stock(), beforeStock);
    assert.equal((await db.query('SELECT count(*)::int n FROM orders WHERE id=$1', [input.id])).rows[0].n, 0);
  }
});

test(
  'authentic but foreign-currency quote cannot be consumed by an AUD order',
  { skip: !process.env.TEST_APP_SECRET },
  async () => {
    const quote = JSON.parse(Buffer.from(product.quoteToken.split('.')[0], 'base64url').toString());
    quote.currency = 'VND';
    const encoded = Buffer.from(JSON.stringify(quote)).toString('base64url');
    const quoteToken =
      encoded + '.' + createHmac('sha256', process.env.TEST_APP_SECRET).update(encoded).digest('base64url');
    const beforeStock = await stock();
    const result = await submit(draft({ items: [{ productId: product.id, quantity: 1, quoteToken }] }));
    okay(result, 422);
    assert.equal(result.data.error.code, 'QUOTE_CURRENCY');
    assert.equal(await stock(), beforeStock);
  }
);

test('print settings read permissions and write permissions follow branch memberships and roles', async () => {
  const defaults = await request(`/branches/${branch.id}/print-settings`, { cookie: cashier.cookie });
  okay(defaults);
  assert.equal(defaults.data.version, 0);
  const body = { expectedVersion: 0, template: defaults.data.template, routing: {} };
  okay(
    await request(`/branches/${branch.id}/print-settings`, { cookie: cashier.cookie, method: 'PUT', body }),
    403
  );
  okay(await request(`/branches/${otherBranch.id}/print-settings`, { cookie: cashier.cookie }), 403);
  okay(await request(`/branches/${randomUUID()}/print-settings`, { cookie: admin.cookie }), 403);
});

test('concurrent print configuration saves use optimistic versions and preserve the winning template', async () => {
  const path = `/branches/${branch.id}/print-settings`;
  const initial = await request(path, { cookie: admin.cookie });
  const body = {
    expectedVersion: initial.data.version,
    template: { ...initial.data.template, businessName: 'POS AU / 澳洲 / Việt', header: 'Welcome\nXin chào' },
    routing: { [product.id]: 'bar' },
  };
  const results = await Promise.all([
    request(path, { cookie: admin.cookie, method: 'PUT', body }),
    request(path, {
      cookie: admin.cookie,
      method: 'PUT',
      body: { ...body, template: { ...body.template, businessName: 'Other register' } },
    }),
  ]);
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  const saved = await request(path, { cookie: admin.cookie });
  okay(saved);
  const winner = results.find((r) => r.status === 200);
  assert.deepEqual(saved.data, winner.data);
  assert.equal(saved.data.version, initial.data.version + 1);
  const refreshed = await request(`/bootstrap?branchId=${branch.id}`, { cookie: admin.cookie });
  assert.deepEqual(refreshed.data.printSettings, saved.data);
  const other = await request(`/branches/${otherBranch.id}/print-settings`, { cookie: admin.cookie });
  assert.equal(other.data.version, 0);
  const audit = await db.query(
    "SELECT detail FROM audit_logs WHERE entity_id=$1 AND action='branch.print-settings' ORDER BY id DESC LIMIT 1",
    [branch.id]
  );
  assert.equal(audit.rows[0].detail.version, saved.data.version);
});

test('print settings reject unsupported images, invalid layouts and foreign product routing atomically', async () => {
  const path = `/branches/${branch.id}/print-settings`;
  const current = (await request(path, { cookie: admin.cookie })).data;
  const body = { expectedVersion: current.version, template: current.template, routing: current.routing };
  for (const template of [
    { ...body.template, logoDataUrl: 'data:image/svg+xml;base64,PHN2Zy8+' },
    { ...body.template, fontSize: 99 },
    { ...body.template, footer: '\u001b@' },
  ])
    okay(await request(path, { cookie: admin.cookie, method: 'PUT', body: { ...body, template } }), 400);
  const foreign = await request(path, {
    cookie: admin.cookie,
    method: 'PUT',
    body: { ...body, routing: { [randomUUID()]: 'kitchen' } },
  });
  okay(foreign, 422);
  assert.equal(foreign.data.error.code, 'PRINT_ROUTING_SCOPE');
  assert.deepEqual((await request(path, { cookie: admin.cookie })).data, current);
});

test('migration marks legacy VND data without numeric conversion and defaults only new tenants to AUD', async () => {
  const client = await db.connect();
  const schema = 'legacy_' + randomUUID().replaceAll('-', '');
  const ids = Array.from({ length: 5 }, () => randomUUID());
  try {
    await client.query('BEGIN');
    await client.query(`CREATE SCHEMA ${schema}`);
    await client.query(`SET LOCAL search_path TO ${schema}`);
    await client.query(
      await readFile(new URL('../apps/api/migrations/001_initial.sql', import.meta.url), 'utf8')
    );
    await client.query('INSERT INTO tenants(id,name) VALUES($1,$2)', [ids[0], 'Existing shop']);
    await client.query('INSERT INTO branches(id,tenant_id,name,code) VALUES($1,$2,$3,$4)', [
      ids[1],
      ids[0],
      'Legacy branch',
      'OLD',
    ]);
    await client.query(
      "INSERT INTO users(id,tenant_id,email,name,password_hash,role) VALUES($1,$2,$3,$4,'unused','admin')",
      [ids[2], ids[0], 'legacy@migration.test', 'Legacy admin']
    );
    await client.query(
      "INSERT INTO products(id,tenant_id,sku,name,category,price) VALUES($1,$2,'OLD','Old coffee','Old',35000)",
      [ids[3], ids[0]]
    );
    await client.query(
      `INSERT INTO orders(id,tenant_id,branch_id,user_id,device_id,payload_hash,receipt_no,created_at,service_type,payment_method,cash_received,change,subtotal,tax,total)
      VALUES($1,$2,$3,$4,'old','original-hash','OLD-001',now(),'takeaway','cash',40000,5000,35000,0,35000)`,
      [ids[4], ids[0], ids[1], ids[2]]
    );
    await client.query(
      await readFile(
        new URL('../apps/api/migrations/002_currency_print_settings.sql', import.meta.url),
        'utf8'
      )
    );
    assert.equal(
      (await client.query('SELECT currency FROM tenants WHERE id=$1', [ids[0]])).rows[0].currency,
      'VND'
    );
    assert.equal(
      (await client.query('SELECT price FROM products WHERE id=$1', [ids[3]])).rows[0].price,
      '35000'
    );
    const oldOrder = (
      await client.query('SELECT currency,total,payload_hash FROM orders WHERE id=$1', [ids[4]])
    ).rows[0];
    assert.deepEqual(oldOrder, { currency: 'VND', total: '35000', payload_hash: 'original-hash' });
    assert.equal(
      (
        await client.query("INSERT INTO tenants(id,name) VALUES($1,'New shop') RETURNING currency", [
          randomUUID(),
        ])
      ).rows[0].currency,
      'AUD'
    );
  } finally {
    await client.query('ROLLBACK');
    client.release();
  }
});

test(
  'legacy VND pending draft with no currency retains its payload hash and syncs once',
  { skip: !process.env.TEST_APP_SECRET },
  async () => {
    const tenantId = randomUUID(),
      branchId = randomUUID(),
      userId = randomUUID(),
      productId = randomUUID();
    const email = 'legacy-' + userId + '@example.test';
    await db.query("INSERT INTO tenants(id,name,currency) VALUES($1,'Legacy VND shop','VND')", [tenantId]);
    await db.query("INSERT INTO branches(id,tenant_id,name,code) VALUES($1,$2,'Legacy branch','VND')", [
      branchId,
      tenantId,
    ]);
    await db.query(
      "INSERT INTO users(id,tenant_id,email,name,password_hash,role) SELECT $1,$2,$3,'Legacy cashier',password_hash,'admin' FROM users WHERE id=$4",
      [userId, tenantId, email, admin.user.id]
    );
    await db.query('INSERT INTO memberships(user_id,branch_id,tenant_id) VALUES($1,$2,$3)', [
      userId,
      branchId,
      tenantId,
    ]);
    await db.query(
      "INSERT INTO products(id,tenant_id,sku,name,category,price) VALUES($1,$2,'VND-COFFEE','Legacy coffee','Coffee',35000)",
      [productId, tenantId]
    );
    await db.query('INSERT INTO inventory(branch_id,product_id,tenant_id,quantity) VALUES($1,$2,$3,10)', [
      branchId,
      productId,
      tenantId,
    ]);
    const session = await login(email, 'PosAuDemo!2026');
    const menu = await request(`/bootstrap?branchId=${branchId}`, { cookie: session.cookie });
    assert.equal(menu.data.currency, 'VND');
    const quote = JSON.parse(
      Buffer.from(menu.data.products[0].quoteToken.split('.')[0], 'base64url').toString()
    );
    delete quote.currency;
    const encoded = Buffer.from(JSON.stringify(quote)).toString('base64url');
    const quoteToken =
      encoded + '.' + createHmac('sha256', process.env.TEST_APP_SECRET).update(encoded).digest('base64url');
    const input = draft({
      branchId,
      cashReceived: 40000,
      offline: true,
      items: [{ productId, quantity: 1, quoteToken }],
    });
    delete input.currency;
    const initialPayload = JSON.stringify(input);
    const created = await request('/sync', {
      cookie: session.cookie,
      method: 'POST',
      body: { orders: [input] },
    });
    okay(created);
    assert.equal(created.data.results[0].status, 'accepted');
    assert.equal(created.data.results[0].order.currency, 'VND');
    assert.equal(created.data.results[0].order.total, 35000);
    const beforeReplay = (await db.query('SELECT payload_hash FROM orders WHERE id=$1', [input.id])).rows[0]
      .payload_hash;
    const replay = await request('/sync', {
      cookie: session.cookie,
      method: 'POST',
      body: { orders: [input] },
    });
    assert.equal(replay.data.results[0].status, 'accepted');
    assert.equal(replay.data.results[0].order.receiptNo, created.data.results[0].order.receiptNo);
    assert.equal(
      (await db.query('SELECT payload_hash FROM orders WHERE id=$1', [input.id])).rows[0].payload_hash,
      beforeReplay
    );
    assert.equal(await stock(branchId, productId), 9);
    assert.equal(JSON.stringify(input), initialPayload);
  }
);
