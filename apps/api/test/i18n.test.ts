import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { createApp } from '../src/app.js';
import { negotiateLocale } from '../src/i18n.js';
import type { Config } from '../src/config.js';
import type { Db } from '../src/db.js';
import { apiMessages, translateApiMessage } from '../../../packages/shared/src/i18n-messages.js';

test('locale negotiation supports weighted vi/en/Chinese regional preferences and safe fallback', () => {
  assert.equal(negotiateLocale(), 'en');
  assert.equal(negotiateLocale('fr-FR,de;q=0.8'), 'en');
  assert.equal(negotiateLocale('en-US,en;q=0.9,vi;q=0.8'), 'en');
  assert.equal(negotiateLocale('en;q=0.3,vi-VN;q=0.9'), 'vi');
  assert.equal(negotiateLocale('fr;q=1,zh-Hans-CN;q=0.8,en;q=0.7'), 'zh-CN');
  assert.equal(negotiateLocale('zh'), 'zh-CN');
  assert.equal(negotiateLocale('ZH-cn'), 'zh-CN');
  assert.equal(negotiateLocale('zh-TW, en;q=0.5'), 'en');
  assert.equal(negotiateLocale('zh-HK'), 'en');
  assert.equal(negotiateLocale('en;q=0,zh;q=0.4'), 'zh-CN');
  assert.equal(negotiateLocale('en;q=2,vi;q=0.3'), 'vi');
  assert.equal(negotiateLocale('vi;q=0,*;q=0.5'), 'en');
});

test('shared API translations preserve dynamic business names and numeric stock balances', () => {
  const message = 'Cà phê [A].杯: tồn kho -12; cần kiểm kê.';
  assert.equal(translateApiMessage(message, 'vi'), message);
  assert.equal(translateApiMessage(message, 'en'), 'Cà phê [A].杯: stock is -12; a stock count is required.');
  assert.equal(translateApiMessage(message, 'zh-CN'), 'Cà phê [A].杯：库存为 -12，需要盘点。');
  assert.equal(translateApiMessage('Món gốc chưa cần dịch', 'en'), 'Món gốc chưa cần dịch');
});

test('every API error literal has English and Chinese translations with matching placeholders', async () => {
  const catalog: Record<string, { en: string; 'zh-CN': string }> = apiMessages;
  for (const [key, translations] of Object.entries(catalog)) {
    const placeholders = (key.match(/\{\w+\}/g) ?? []).sort();
    for (const locale of ['en', 'zh-CN'] as const) {
      assert(translations[locale].trim().length > 0, `${key}/${locale}`);
      assert.deepEqual((translations[locale].match(/\{\w+\}/g) ?? []).sort(), placeholders, key);
    }
  }
  const files = [
    'app.ts',
    'auth.ts',
    'errors.ts',
    'orders.ts',
    'security.ts',
    'validation.ts',
    'print-settings.ts',
  ];
  for (const file of files) {
    const source = await readFile(fileURLToPath(new URL(`../src/${file}`, import.meta.url)), 'utf8');
    const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
    const visit = (node: ts.Node) => {
      if (ts.isNewExpression(node) && node.expression.getText(tree) === 'AppError') {
        const message = node.arguments?.[2];
        if (message && ts.isStringLiteral(message))
          assert(message.text in catalog, `Missing translation: ${message.text}`);
      }
      if (ts.isCallExpression(node) && node.expression.getText(tree) === 'localizedMessage') {
        const message = node.arguments[1];
        if (message && ts.isStringLiteral(message))
          assert(message.text in catalog, `Missing translation: ${message.text}`);
      }
      ts.forEachChild(node, visit);
    };
    visit(tree);
  }
});

let server: Server;
let base: string;
const origin = 'https://pos.example.test';
before(async () => {
  // HTTP tests isolate presentation behavior. Existing integration tests cover PostgreSQL/business logic.
  const pool = {
    async query(sql: string) {
      if (sql.includes('SELECT u.*,s.expires_at'))
        return {
          rows: [
            {
              id: '11111111-1111-4111-8111-111111111111',
              tenant_id: '22222222-2222-4222-8222-222222222222',
              name: 'Tên gốc / 原名',
              email: 'test@example.test',
              role: 'cashier',
              expires_at: new Date(Date.now() + 3600000),
            },
          ],
          rowCount: 1,
        };
      return { rows: [], rowCount: 0 };
    },
  } as unknown as Db;
  const config: Config = {
    databaseUrl: 'unused',
    secret: 'unit-test-secret-at-least-thirty-two-characters',
    port: 0,
    origin,
    secureCookies: false,
    sessionHours: 168,
    quoteHours: 72,
    webDist: '/nonexistent-pos-i18n-test',
  };
  server = createServer(createApp(pool, config));
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
after(async () => {
  server.closeAllConnections();
  await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
});
function request(path: string, locale: string, options: RequestInit = {}) {
  return fetch(base + path, {
    ...options,
    headers: {
      'Accept-Language': locale,
      Origin: origin,
      'X-POS-Request': '1',
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });
}

test('HTTP errors negotiate language while retaining status, code and canonical messageKey', async () => {
  for (const [locale, expected] of [
    ['vi', 'Vui lòng đăng nhập để đồng bộ dữ liệu.'],
    ['en-GB', 'Please sign in to synchronize data.'],
    ['zh-Hans', '请先登录以同步数据。'],
  ]) {
    const response = await request('/api/auth/me', locale);
    assert.equal(response.status, 401);
    const body = await response.json();
    assert.equal(body.error.code, 'UNAUTHENTICATED');
    assert.equal(body.error.message, expected);
    assert.equal(body.error.messageKey, 'Vui lòng đăng nhập để đồng bộ dữ liệu.');
    assert.equal(response.headers.get('content-language'), negotiateLocale(locale));
    assert.match(response.headers.get('vary') ?? '', /Accept-Language/i);
  }
});

test('validation and malformed JSON responses avoid untranslated SDK diagnostics', async () => {
  const invalid = await request('/api/auth/login', 'zh-CN', {
    method: 'POST',
    body: JSON.stringify({ email: 'bad', password: '' }),
  });
  assert.equal(invalid.status, 400);
  assert.deepEqual((await invalid.json()).error, {
    code: 'VALIDATION',
    message: '提交的数据无效。',
    messageKey: 'Dữ liệu không hợp lệ.',
  });
  const malformed = await request('/api/auth/login', 'en', { method: 'POST', body: '{ broken json' });
  assert.equal(malformed.status, 400);
  assert.equal((await malformed.json()).error.message, 'The JSON request body is invalid.');
});

test('oversized JSON errors are localized before body parsing', async () => {
  const response = await request('/api/auth/login', 'zh-CN', {
    method: 'POST',
    body: JSON.stringify({ payload: 'a'.repeat(1048576) }),
  });
  assert.equal(response.status, 413);
  const body = await response.json();
  assert.equal(body.error.code, 'PAYLOAD_LIMIT');
  assert.equal(body.error.message, '请求数据超过 1 MiB 限制，请减少本次同步的订单数量。');
  assert.equal(response.headers.get('content-language'), 'zh-CN');
});

test('per-order sync errors localize independently and retain the canonical key for saved queues', async () => {
  const id = '33333333-3333-4333-8333-333333333333';
  const response = await request('/api/sync', 'en', {
    method: 'POST',
    headers: { Cookie: 'pos_session=unit-session' },
    body: JSON.stringify({ orders: [{ id }] }),
  });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.results[0].id, id);
  assert.equal(body.results[0].status, 'rejected');
  assert.equal(body.results[0].code, 'VALIDATION');
  assert.equal(body.results[0].message, 'The order data is invalid.');
  assert.equal(body.results[0].messageKey, 'Dữ liệu đơn không hợp lệ.');
  assert.equal(body.results[0].retryable, false);
});

test('rate limit response uses the current request language instead of a cached language', async () => {
  for (let i = 0; i < 31; i++) await request('/api/auth/login', 'en', { method: 'POST', body: '{}' });
  const response = await request('/api/auth/login', 'zh-CN', { method: 'POST', body: '{}' });
  assert.equal(response.status, 429);
  const body = await response.json();
  assert.equal(body.error.code, 'RATE_LIMIT');
  assert.equal(body.error.message, '登录尝试过多，请稍后重试。');
  assert.equal(body.error.messageKey, 'Quá nhiều lần đăng nhập. Vui lòng thử lại sau.');
});
