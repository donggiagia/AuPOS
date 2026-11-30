import { afterEach, describe, expect, it } from 'vitest';
import { calculateTotals, formatMoneyInput, getCurrency, parseMoneyInput, setCurrency, subscribeCurrency } from './money';
import type { Product } from '@pos/shared';

afterEach(() => setCurrency('AUD'));
describe('AUD integer cents and legacy VND', () => {
  it('defaults to AUD and converts exact decimal input without binary-float rounding', () => {
    expect(getCurrency()).toBe('AUD');
    expect(parseMoneyInput('3.50')).toBe(350);
    expect(parseMoneyInput('0.29')).toBe(29);
    expect(parseMoneyInput('10.5')).toBe(1050);
    expect(parseMoneyInput('100')).toBe(10000);
    expect(formatMoneyInput(29)).toBe('0.29');
    expect(formatMoneyInput(1050)).toBe('10.50');
  });
  it('rejects fractional cents, exponent notation, grouped numbers and unsafe values', () => {
    for (const value of ['', '-1', '0.001', '1e3', '1,000.00', 'abc', '9007199254740992'])
      expect(parseMoneyInput(value),value).toBeNull();
  });
  it('keeps original VND units when editing an existing VND business', () => {
    expect(parseMoneyInput('35000','VND')).toBe(35000);
    expect(parseMoneyInput('3.50','VND')).toBeNull();
    expect(formatMoneyInput(35000,'VND')).toBe('35000');
  });
  it('uses integer cents for line tax and quantity calculations', () => {
    const product = {price:29,taxBps:1000} as Product;
    expect(calculateTotals([{product,quantity:3}])).toEqual({subtotal:87,tax:9,total:96});
  });
  it('notifies monetary displays when switching between businesses without changing language', () => {
    let count=0;const unsubscribe=subscribeCurrency(()=>count++);
    setCurrency('VND');expect(getCurrency()).toBe('VND');expect(count).toBe(1);
    setCurrency('VND');expect(count).toBe(1);unsubscribe();
    setCurrency('AUD');expect(count).toBe(1);
  });
});
