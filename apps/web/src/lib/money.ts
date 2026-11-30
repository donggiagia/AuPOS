import type { Currency, Product } from '@pos/shared';

export const DEFAULT_CURRENCY: Currency = 'AUD';
let currentCurrency: Currency = DEFAULT_CURRENCY;
const currencyListeners = new Set<() => void>();
export const getCurrency = () => currentCurrency;
export function subscribeCurrency(listener: () => void) {
  currencyListeners.add(listener);
  return () => { currencyListeners.delete(listener); };
}
export function setCurrency(currency: Currency) {
  if (currency === currentCurrency) return;
  currentCurrency = currency;
  for (const listener of currencyListeners) listener();
}
export const currencyScale = (currency: Currency) => currency === 'AUD' ? 100 : 1;

/** Money enters and leaves forms in major units; persisted values are integer minor units. */
export function parseMoneyInput(text: string, currency: Currency = DEFAULT_CURRENCY): number | null {
  const trimmed = text.trim();
  const pattern = currency === 'AUD' ? /^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/ : /^(?:0|[1-9]\d*)$/;
  if (!pattern.test(trimmed)) return null;
  const [whole, fraction = ''] = trimmed.split('.');
  const value = Number(whole) * currencyScale(currency) + (currency === 'AUD' ? Number(fraction.padEnd(2, '0')) : 0);
  return Number.isSafeInteger(value) && value >= 0 ? value : null;
}
export function formatMoneyInput(minor: number, currency: Currency = DEFAULT_CURRENCY): string {
  if (!Number.isSafeInteger(minor) || minor < 0) return '';
  if (currency === 'VND') return String(minor);
  return `${Math.floor(minor / 100)}.${String(minor % 100).padStart(2, '0')}`;
}
export function calculateTotals(items: { product: Product; quantity: number }[]) {
  const subtotal = items.reduce((sum, i) => sum + i.product.price * i.quantity, 0);
  const tax = items.reduce(
    (sum, i) => sum + Math.round((i.product.price * i.quantity * i.product.taxBps) / 10_000),
    0
  );
  return { subtotal, tax, total: subtotal + tax };
}
