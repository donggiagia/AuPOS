import { useMemo, useSyncExternalStore } from 'react';
import type { Currency } from '@pos/shared';
import { getCurrency, subscribeCurrency } from '../lib/money';
import { dateTime, getLocale, money, number, setLocale, subscribeLocale, t, type Params } from './runtime';

export function useI18n(currencyOverride?: Currency) {
  const locale = useSyncExternalStore(subscribeLocale, getLocale, () => 'en' as const);
  const activeCurrency = useSyncExternalStore(subscribeCurrency, getCurrency, () => 'AUD' as const);
  const currency = currencyOverride ?? activeCurrency;
  return useMemo(
    () => ({
      locale,
      currency,
      setLocale,
      t: (source: string, params?: Params) => t(source, params, locale),
      money: (value: number, override?: Currency) => money(value, locale, override ?? currency),
      number: (value: number) => number(value, locale),
      dateTime: (value: string) => dateTime(value, locale),
    }),
    [locale, currency]
  );
}
