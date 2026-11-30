import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canonical,
  hashPassword,
  verifyPassword,
  signQuote,
  verifyQuote,
  priceLines,
  type Quote,
} from '../src/security.js';
import { orderSchema } from '../src/validation.js';
const secret = 'integration-only-secret-at-least-32-characters';
const quote: Quote = {
  tenantId: 't',
  userId: 'u',
  branchId: 'b',
  productId: 'p',
  price: 15555,
  taxBps: 800,
  version: 1,
  name: 'Latte',
  sku: 'CF',
  issuedAt: 1000,
  expiresAt: 2000,
};
test('password uses salted scrypt and rejects wrong password', async () => {
  const hash = await hashPassword('correct');
  assert.equal(await verifyPassword('correct', hash), true);
  assert.equal(await verifyPassword('wrong', hash), false);
  assert.notEqual(await hashPassword('correct'), hash);
});
test('quote signature detects forged price and expiry', () => {
  const signed = signQuote(quote, secret);
  assert.equal(verifyQuote(signed, secret, 1500).price, 15555);
  const [p, s] = signed.split('.');
  const changed =
    Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(p, 'base64url').toString()), price: 1 })).toString(
      'base64url'
    ) +
    '.' +
    s;
  assert.throws(() => verifyQuote(changed, secret, 1500), /Chữ ký/);
  assert.throws(() => verifyQuote(signed, secret, 3000), /72 giờ/);
});
test('VND arithmetic rounds tax on each line and lineTotal includes tax', () => {
  assert.deepEqual(
    priceLines([
      { price: 15555, quantity: 3, taxBps: 800 },
      { price: 999, quantity: 1, taxBps: 800 },
    ]),
    { subtotal: 47664, tax: 3813, total: 51477, lines: [50398, 1079] }
  );
});
test('canonical payload does not depend on object key order but catches changes', () => {
  assert.equal(canonical({ b: 2, a: { d: 1, c: 3 } }), canonical({ a: { c: 3, d: 1 }, b: 2 }));
  assert.notEqual(canonical({ x: 1 }), canonical({ x: 2 }));
});
test('schema rejects duplicate item IDs and missing dine-in table', () => {
  const id = '11111111-1111-4111-8111-111111111111';
  const item = { productId: id, quantity: 1, quoteToken: 'x'.repeat(30) };
  assert.equal(
    orderSchema.safeParse({
      id,
      branchId: id,
      deviceId: 'test',
      createdAt: new Date().toISOString(),
      serviceType: 'dine_in',
      tableId: null,
      customerName: '',
      notes: '',
      paymentMethod: 'cash',
      cashReceived: 100000,
      offline: false,
      items: [item, item],
    }).success,
    false
  );
});
