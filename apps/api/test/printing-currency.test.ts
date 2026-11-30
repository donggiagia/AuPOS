import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultPrintSettings } from '../../../packages/shared/src/printing.js';
import { printSettingsSchema } from '../src/print-settings.js';
import { priceLines, signQuote, verifyQuote, type Quote } from '../src/security.js';
import { orderSchema } from '../src/validation.js';

test('AUD is calculated in integer cents with line-level tax rounding', () => {
  assert.deepEqual(
    priceLines([
      { price: 105, taxBps: 1000, quantity: 1 },
      { price: 105, taxBps: 1000, quantity: 1 },
    ]),
    {
      subtotal: 210,
      tax: 22,
      total: 232,
      lines: [116, 116],
    }
  );
  assert.deepEqual(priceLines([{ price: 350, taxBps: 0, quantity: 3 }]), {
    subtotal: 1050,
    tax: 0,
    total: 1050,
    lines: [1050],
  });
});
test('currency is part of the signed quote and unsupported currencies are rejected', () => {
  const secret = 'test-currency-signing-secret-at-least-32';
  const quote: Quote = {
    tenantId: 't',
    userId: 'u',
    branchId: 'b',
    productId: 'p',
    price: 350,
    taxBps: 0,
    version: 1,
    name: 'Coffee',
    sku: 'C',
    issuedAt: 100,
    expiresAt: 200,
    currency: 'AUD',
  };
  const token = signQuote(quote, secret);
  assert.equal(verifyQuote(token, secret, 150).currency, 'AUD');
  const [payload, signature] = token.split('.');
  const changed = JSON.parse(Buffer.from(payload, 'base64url').toString());
  changed.currency = 'VND';
  assert.throws(
    () =>
      verifyQuote(Buffer.from(JSON.stringify(changed)).toString('base64url') + '.' + signature, secret, 150),
    /Chữ ký/
  );
  assert.throws(
    () => verifyQuote(signQuote({ ...quote, currency: 'USD' } as unknown as Quote, secret), secret, 150),
    /Dữ liệu giá/
  );
});
test('legacy drafts retain missing currency while new drafts accept only supported currencies', () => {
  const id = '11111111-1111-4111-8111-111111111111';
  const draft = {
    id,
    branchId: id,
    deviceId: 'x',
    createdAt: new Date().toISOString(),
    serviceType: 'takeaway',
    tableId: null,
    customerName: '',
    notes: '',
    paymentMethod: 'cash',
    cashReceived: 500,
    items: [{ productId: id, quantity: 1, quoteToken: 'x'.repeat(30) }],
    offline: true,
  };
  assert.equal(Object.hasOwn(orderSchema.parse(draft), 'currency'), false);
  assert.equal(orderSchema.parse({ ...draft, currency: 'AUD' }).currency, 'AUD');
  assert.equal(orderSchema.safeParse({ ...draft, currency: 'USD' }).success, false);
  assert.equal(orderSchema.safeParse({ ...draft, currency: 'AUD', cashReceived: 3.5 }).success, false);
});
test('print configuration limits untrusted images, control characters, font sizes and routing keys', () => {
  const defaults = defaultPrintSettings();
  const input = { expectedVersion: 0, template: defaults.template, routing: {} };
  assert.equal(printSettingsSchema.safeParse(input).success, true);
  for (const patch of [
    { logoDataUrl: 'data:image/svg+xml;base64,PHN2Zy8+' },
    { logoDataUrl: 'https://remote.example/logo.png' },
    { logoDataUrl: 'data:image/png;base64,' + 'A'.repeat(210000) },
    { header: '\x1b@' },
    { fontSize: 5 },
    { fontSize: 19 },
  ])
    assert.equal(
      printSettingsSchema.safeParse({ ...input, template: { ...input.template, ...patch } }).success,
      false
    );
  assert.equal(printSettingsSchema.safeParse({ ...input, routing: { Coffee: 'bar' } }).success, false);
  assert.equal(printSettingsSchema.safeParse({ ...input, deviceIp: '192.168.1.2' }).success, false);
});
