import { randomBytes, scrypt as scryptCb, timingSafeEqual, createHash, createHmac } from 'node:crypto';
import { promisify } from 'node:util';
import type { Currency } from '@pos/shared';
import { AppError } from './errors.js';
const scrypt = promisify(scryptCb);
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString('hex');
  const key = (await scrypt(password, salt, 64)) as Buffer;
  return `scrypt:${salt}:${key.toString('hex')}`;
}
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, salt, encoded] = stored.split(':');
  if (scheme !== 'scrypt' || !salt || !encoded) return false;
  const actual = (await scrypt(password, salt, 64)) as Buffer;
  const expected = Buffer.from(encoded, 'hex');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
export const digest = (input: string) => createHash('sha256').update(input).digest('hex');
export function canonical(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (value && typeof value === 'object')
    return (
      '{' +
      Object.entries(value)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => JSON.stringify(k) + ':' + canonical(v))
        .join(',') +
      '}'
    );
  return JSON.stringify(value);
}
export interface Quote {
  /** Absent on old signed quotes: legacy VND. */
  currency?: Currency;
  tenantId: string;
  userId: string;
  branchId: string;
  productId: string;
  price: number;
  taxBps: number;
  version: number;
  name: string;
  sku: string;
  issuedAt: number;
  expiresAt: number;
}
export function signQuote(quote: Quote, secret: string): string {
  const payload = Buffer.from(JSON.stringify(quote)).toString('base64url');
  return payload + '.' + createHmac('sha256', secret).update(payload).digest('base64url');
}
export function verifyQuote(token: string, secret: string, now = Date.now(), allowExpired = false): Quote {
  const [payload, sig, extra] = token.split('.');
  if (!payload || !sig || extra) throw new AppError(422, 'INVALID_QUOTE', 'Dữ liệu giá không hợp lệ.');
  const expected = createHmac('sha256', secret).update(payload).digest();
  const actual = Buffer.from(sig, 'base64url');
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected))
    throw new AppError(422, 'INVALID_QUOTE', 'Chữ ký bảng giá không hợp lệ.');
  let data: Quote;
  try {
    data = JSON.parse(Buffer.from(payload, 'base64url').toString());
  } catch {
    throw new AppError(422, 'INVALID_QUOTE', 'Không đọc được dữ liệu giá.');
  }
  if (
    (data.currency !== undefined && !['AUD', 'VND'].includes(data.currency)) ||
    !Number.isSafeInteger(data.price) ||
    data.price < 0 ||
    !Number.isInteger(data.taxBps) ||
    data.taxBps < 0 ||
    data.taxBps > 10000 ||
    !Number.isFinite(data.expiresAt) ||
    !Number.isFinite(data.issuedAt)
  )
    throw new AppError(422, 'INVALID_QUOTE', 'Dữ liệu giá không hợp lệ.');
  if (!allowExpired && data.expiresAt < now)
    throw new AppError(
      409,
      'QUOTE_EXPIRED',
      'Bảng giá đã quá hạn 72 giờ. Giữ đơn để quản lý đối soát, không thu tiền lại.'
    );
  return data;
}
export function priceLines(items: { price: number; taxBps: number; quantity: number }[]) {
  let subtotal = 0,
    tax = 0;
  const lines = items.map((item) => {
    const base = item.price * item.quantity;
    const itemTax = Math.round((base * item.taxBps) / 10000);
    subtotal += base;
    tax += itemTax;
    return base + itemTax;
  });
  const total = subtotal + tax;
  if (!Number.isSafeInteger(total) || total > 100000000000)
    throw new AppError(422, 'TOTAL_LIMIT', 'Giá trị đơn vượt giới hạn cho phép.');
  return { subtotal, tax, total, lines };
}
