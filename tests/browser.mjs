/** Real Chromium + real API/PostgreSQL. Run through run-integration.mjs. */
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import pg from 'pg';
const base = process.env.APP_BASE_URL ?? 'http://localhost:3100';
const screenshotDir = path.resolve('test-results/screenshots');
await mkdir(screenshotDir, { recursive: true });
const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM_PATH ?? (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const db = new pg.Client({ connectionString: process.env.TEST_DATABASE_URL });
await db.connect();
const errors = [];
const context = await browser.newContext({
  viewport: { width: 1536, height: 1000 },
  locale: 'vi-VN',
  timezoneId: 'Asia/Ho_Chi_Minh',
});
const page = await context.newPage();
page.on('pageerror', (error) => errors.push(error.message));
async function login(target) {
  await target.goto(base, { waitUntil: 'domcontentloaded' });
  await target.getByLabel('Email', { exact: true }).fill('admin@posau.local');
  await target.getByLabel('Mật khẩu', { exact: true }).fill('PosAuDemo!2026');
  await target.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await target.locator('.product-card').first().waitFor();
  await target.waitForFunction(() => navigator.serviceWorker?.controller !== null);
}
async function records(target) {
  return target.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const req = indexedDB.open('pos-au-v1');
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const db = req.result;
          const query = db.transaction('orders').objectStore('orders').getAll();
          query.onsuccess = () => {
            resolve(query.result);
            db.close();
          };
        };
      })
  );
}
async function waitUntil(check, label, timeout = 15000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    if (await check()) return;
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error('Timeout: ' + label);
}
async function sell(customer, offline = false) {
  await page.locator('.product-card').first().click();
  await page.getByLabel('Tên khách hàng', { exact: true }).fill(customer);
  await page.locator('.checkout-button').click();
  if (offline) {
    assert(await page.getByRole('button', { name: 'Thẻ', exact: true }).isDisabled());
    assert(await page.getByRole('button', { name: 'Chuyển khoản', exact: true }).isDisabled());
  }
  await page.getByRole('button', { name: 'Xác nhận đã thu tiền', exact: true }).click();
  await page.getByRole('dialog', { name: 'Phiếu bán hàng', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Hoàn tất', exact: true }).click();
  const all = await records(page);
  const sale = all.find((r) => r.draft.customerName === customer);
  assert(sale, 'Paid receipt durably written to IndexedDB');
  return sale;
}
try {
  await login(page);
  await page.screenshot({ path: path.join(screenshotDir, '01-pos-desktop.png'), fullPage: true });
  const onlineSale = await sell('BROWSER-ONLINE-' + Date.now());
  await waitUntil(
    async () => (await records(page)).find((r) => r.id === onlineSale.id)?.syncStatus === 'synced',
    'online order accepted'
  );
  console.log('PASS browser: login, catalog, cash checkout and server receipt.');

  const remoteContext = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    locale: 'vi-VN',
  });
  const remote = await remoteContext.newPage();
  remote.on('pageerror', (error) => errors.push(error.message));
  await login(remote);
  await remote.getByRole('button', { name: 'Bếp & pha chế', exact: true }).click();

  await context.setOffline(true);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('.product-card').first().waitFor();
  await waitUntil(
    async () => (await page.locator('.connection').innerText()).includes('Ngoại tuyến'),
    'offline indicator'
  );
  const offlineSale = await sell('BROWSER-OFFLINE-' + Date.now(), true);
  assert.equal(offlineSale.syncStatus, 'pending');
  assert.equal(
    (await db.query('SELECT count(*)::int n FROM orders WHERE id=$1', [offlineSale.id])).rows[0].n,
    0
  );
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('.product-card').first().waitFor();
  const recovered = (await records(page)).find((r) => r.id === offlineSale.id);
  assert.deepEqual(recovered.draft, offlineSale.draft);
  assert.equal(recovered.syncStatus, 'pending');
  await page.screenshot({ path: path.join(screenshotDir, '02-pos-offline.png'), fullPage: true });
  console.log(
    'PASS browser: app opens after full offline reload; cash order persists unchanged across reload.'
  );

  await context.setOffline(false);
  await waitUntil(
    async () => (await records(page)).find((r) => r.id === offlineSale.id)?.syncStatus === 'synced',
    'offline outbox synchronized',
    20000
  );
  assert.equal(
    (await db.query('SELECT count(*)::int n FROM orders WHERE id=$1', [offlineSale.id])).rows[0].n,
    1
  );
  assert.equal(
    (
      await db.query("SELECT count(*)::int n FROM stock_movements WHERE order_id=$1 AND reason='sale'", [
        offlineSale.id,
      ])
    ).rows[0].n,
    1
  );
  await remote.getByText(offlineSale.draft.customerName, { exact: true }).waitFor({ timeout: 8000 });
  console.log(
    'PASS browser: reconnection sync produces exactly one DB order/stock movement; second device updates live.'
  );

  // Simulate server commit followed by a lost HTTP acknowledgement.
  let dropped = false;
  await page.route('**/api/sync', async (route) => {
    if (!dropped) {
      dropped = true;
      await route.fetch();
      await route.abort('failed');
    } else await route.continue();
  });
  const lost = await sell('BROWSER-LOST-ACK-' + Date.now());
  assert(dropped);
  assert.equal((await db.query('SELECT count(*)::int n FROM orders WHERE id=$1', [lost.id])).rows[0].n, 1);
  await context.setOffline(true);
  await context.setOffline(false);
  await waitUntil(
    async () => (await records(page)).find((r) => r.id === lost.id)?.syncStatus === 'synced',
    'lost acknowledgement retried',
    20000
  );
  assert.equal(
    (
      await db.query("SELECT count(*)::int n FROM stock_movements WHERE order_id=$1 AND reason='sale'", [
        lost.id,
      ])
    ).rows[0].n,
    1
  );
  await page.unroute('**/api/sync');
  console.log('PASS browser: lost server acknowledgement retries same UUID, with one stock debit.');

  await page.getByRole('button', { name: 'Tổng quan', exact: true }).click();
  await page.locator('.stat-card').first().waitFor();
  await page.screenshot({ path: path.join(screenshotDir, '03-dashboard.png'), fullPage: true });
  await page.getByRole('button', { name: 'Đồng bộ', exact: true }).click();
  await page.getByText('Tất cả đã được ghi nhận', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Bán hàng', exact: true }).click();
  const select = page.getByLabel('Chi nhánh', { exact: true });
  const branchIds = await select.locator('option').evaluateAll((options) => options.map((o) => o.value));
  await select.selectOption(branchIds[1]);
  await waitUntil(async () => (await select.inputValue()) === branchIds[1], 'branch switched');
  await page.locator('.product-card').first().waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: path.join(screenshotDir, '04-pos-mobile.png'), fullPage: true });
  const metrics = await page.evaluate(() => ({
    width: innerWidth,
    scroll: document.documentElement.scrollWidth,
  }));
  assert(metrics.scroll <= metrics.width + 1, `Mobile overflows horizontally: ${JSON.stringify(metrics)}`);
  assert.deepEqual(errors, [], 'No unhandled browser exceptions');
  console.log('PASS browser: dashboard, branch switch, empty sync queue, mobile layout and no JS errors.');
  console.log('BROWSER QA ALL PASSED');
  await remoteContext.close();
} catch (error) {
  await page.screenshot({ path: path.join(screenshotDir, 'failure.png'), fullPage: true }).catch(() => {});
  console.error('UI text on failure:', (await page.locator('body').innerText()).slice(-4500));
  throw error;
} finally {
  await context.close();
  await browser.close();
  await db.end();
}
