// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  LOCALES,
  intlLocale,
  dateTime,
  getLocale,
  initializeLocale,
  messages,
  money,
  number,
  setLocale,
  subscribeLocale,
  t,
} from './runtime';

beforeEach(() => {
  localStorage.clear();
  initializeLocale();
  setLocale('vi');
});
afterEach(() => vi.restoreAllMocks());

describe('Local language preference and complete offline catalog', () => {
  it('offers priority and preview market locales with safe English fallback', () => {
    expect(LOCALES.length).toBeGreaterThanOrEqual(50);
    for (const code of ['vi','en','zh-CN','en-GB','fr-FR','de-DE','ja-JP','ko-KR','ar-AE','he-IL','zh-TW'])
      expect(LOCALES).toContain(code);
    localStorage.setItem('pos-au.locale', 'unsupported-locale');
    initializeLocale();
    expect(getLocale()).toBe('en');
    expect(document.documentElement.lang).toBe('en-AU');
  });

  it('persists the selected language and restores it on application initialization', () => {
    setLocale('en');
    expect(localStorage.getItem('pos-au.locale')).toBe('en');
    expect(document.documentElement.lang).toBe('en-AU');
    localStorage.setItem('pos-au.locale', 'zh-CN');
    initializeLocale();
    expect(getLocale()).toBe('zh-CN');
    expect(document.documentElement.lang).toBe('zh-CN');
  });

  it('notifies subscribers and reacts to another tab changing the stored choice', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeLocale(listener);
    setLocale('en');
    expect(listener).toHaveBeenCalled();
    localStorage.setItem('pos-au.locale', 'zh-CN');
    window.dispatchEvent(
      new StorageEvent('storage', {
        key: 'pos-au.locale',
        oldValue: 'en',
        newValue: 'zh-CN',
        storageArea: localStorage,
      })
    );
    expect(getLocale()).toBe('zh-CN');
    const calls = listener.mock.calls.length;
    unsubscribe();
    setLocale('vi');
    expect(listener).toHaveBeenCalledTimes(calls);
  });

  it('keeps switching usable if browser storage writes are unavailable', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Blocked', 'SecurityError');
    });
    expect(() => setLocale('en')).not.toThrow();
    expect(getLocale()).toBe('en');
    expect(document.documentElement.lang).toBe('en-AU');
  });

  it('falls back safely if storage cannot be read during initialization', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('Blocked', 'SecurityError');
    });
    expect(() => initializeLocale()).not.toThrow();
    expect(getLocale()).toBe('en');
  });

  it('bundles nonempty English and Chinese translations with matching placeholders', () => {
    const entries = Object.entries(messages);
    expect(entries.length).toBeGreaterThan(200);
    const placeholders = (value: string) =>
      [...new Set([...value.matchAll(/\{([A-Za-z][\w]*)\}/g)].map((match) => match[1]))].sort();
    for (const [source, values] of entries) {
      expect(values.en.trim(), source + ' EN').not.toBe('');
      expect(values['zh-CN'].trim(), source + ' ZH').not.toBe('');
      expect(placeholders(values.en), source + ' EN placeholders').toEqual(placeholders(source));
      expect(placeholders(values['zh-CN']), source + ' ZH placeholders').toEqual(placeholders(source));
    }
  });

  it('translates draft-market navigation and keeps financial values unchanged', () => {
    expect(t('Đăng nhập', undefined, 'fr-FR')).toBe('Connexion');
    expect(t('Bán hàng', undefined, 'de-DE')).toBe('Verkauf');
    expect(t('Thực đơn', undefined, 'ja-JP')).toBe('メニュー');
    expect(t('Welcome', undefined, 'zh-TW')).toBe('歡迎');
    expect(t('Sign in', undefined, 'ar-AE')).toBe('تسجيل الدخول');
    setLocale('ar-AE');
    expect(document.documentElement.dir).toBe('rtl');
    setLocale('en');
    expect(document.documentElement.dir).toBe('ltr');
    expect(money(2590, 'de-DE', 'AUD')).toContain('25,90');
  });

  it('translates genuine UI keys and leaves unknown business text unchanged', () => {
    expect(t('Đăng nhập', undefined, 'en')).toBe('Sign in');
    expect(t('Đăng nhập', undefined, 'zh-CN')).toBe('登录');
    expect(t('Mật khẩu', undefined, 'en')).toBe('Password');
    expect(t('Mật khẩu', undefined, 'zh-CN')).toBe('密码');
    expect(t('Tên món do khách hàng tự nhập 123', undefined, 'en')).toBe('Tên món do khách hàng tự nhập 123');
  });

  it('re-renders persisted dynamic warnings in a new language without translating their product names', () => {
    const original = 'Cà phê sữa đá: tồn kho -3; cần kiểm kê.';
    const english = t(original, undefined, 'en');
    expect(english).toBe('Cà phê sữa đá: stock is -3; a stock count is required.');
    const chinese = t(english, undefined, 'zh-CN');
    expect(chinese).toBe('Cà phê sữa đá：库存为 -3，需要盘点。');
    expect(t(chinese, undefined, 'vi')).toBe(original);
  });

  it('formats default AUD cents and explicit legacy VND without currency conversion across languages', () => {
    for (const locale of LOCALES) {
      setLocale(locale);
      expect(money(350, locale, 'AUD')).toBe(
        new Intl.NumberFormat(intlLocale(locale), {
          style: 'currency',
          currency: 'AUD',
          currencyDisplay: 'code',
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        }).format(3.50)
      );
      expect(money(35000, locale, 'VND')).toBe(
        new Intl.NumberFormat(intlLocale(locale), {
          style: 'currency',
          currency: 'VND',
          currencyDisplay: 'code',
          maximumFractionDigits: 0,
        }).format(35000)
      );
      expect(number(12345)).toBe(new Intl.NumberFormat(intlLocale(locale)).format(12345));
      expect(dateTime('2026-11-22T03:04:00.000Z')).not.toBe('—');
    }
  });
});
