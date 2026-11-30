import { apiMessages } from '@pos/shared/i18n-messages';
import { uiMessages } from './ui-messages';
import { clientMessages } from './client-messages';
import { printMessages } from '../printing/messages';
import { printingMessages } from './printing-messages';
import type { Currency } from '@pos/shared';
import { currencyScale, getCurrency } from '../lib/money';
import { getLocaleEntry, intlLocale, isSupportedLocale, type Locale } from './locale-catalog';
import { translateMarketLabel } from './market-messages';

export { LOCALES, getLocaleEntry, intlLocale } from './locale-catalog';
export type { Locale } from './locale-catalog';
export type Params = Record<string, string | number>;
export type Translation = { en: string; 'zh-CN': string };
export const STORAGE_KEY = 'pos-au.locale';
export const messages: Readonly<Record<string, Translation>> = Object.freeze({
  ...apiMessages,
  ...clientMessages,
  ...uiMessages,
  ...printMessages,
  ...printingMessages,
});
const listeners = new Set<() => void>();
const normalizeLocale = (value: unknown): Locale =>
  value === 'zh' ? 'zh-CN' : isSupportedLocale(value) ? value : 'en';
function readStoredLocale(): Locale {
  try {
    return normalizeLocale(globalThis.localStorage?.getItem(STORAGE_KEY));
  } catch {
    return 'en';
  }
}
let currentLocale: Locale = readStoredLocale();
export const getLocale = () => currentLocale;
export function subscribeLocale(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
const exactSources = new Map<string, string>();
type Template = { source: string; expression: RegExp; names: string[]; specificity: number };
const templates: Template[] = [];
const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
for (const [source, entry] of Object.entries(messages)) {
  for (const text of [source, entry.en, entry['zh-CN']]) {
    if (!exactSources.has(text)) exactSources.set(text, source);
    if (!/\{\w+\}/.test(text)) continue;
    const names: string[] = [];
    let expression = '^',
      offset = 0,
      specificity = 0;
    for (const match of text.matchAll(/\{([A-Za-z][A-Za-z0-9_]*)\}/g)) {
      const literal = text.slice(offset, match.index);
      expression += escapeRegex(literal) + '([\\s\\S]*?)';
      specificity += literal.length;
      names.push(match[1]);
      offset = match.index + match[0].length;
    }
    const suffix = text.slice(offset);
    expression += escapeRegex(suffix) + '$';
    specificity += suffix.length;
    templates.push({ source, expression: new RegExp(expression, 'u'), names, specificity });
  }
}
templates.sort((a, b) => b.specificity - a.specificity);
function render(source: string, params: Params, locale: Locale, depth = 0): string {
  const entry = messages[source];
  const base = getLocaleEntry(locale).base;
  // VI, EN and Simplified Chinese retain their existing complete UI catalog.
  // Draft markets first look up translated core labels, then fall back to English.
  const selected = base === 'vi' ? source
    : base === 'zh-Hans' ? (entry?.['zh-CN'] ?? source)
    : base === 'en' ? (entry?.en ?? source)
    : (translateMarketLabel(entry?.en ?? source, base) ?? entry?.en ?? source);
  return selected.replace(/\{([A-Za-z][A-Za-z0-9_]*)\}/g, (placeholder, name: string) => {
    const value = params[name];
    if (value === undefined) return placeholder;
    if (name === 'detail' && typeof value === 'string' && depth < 2)
      return translate(value, {}, locale, depth + 1);
    return typeof value === 'number' ? number(value, locale) : value;
  });
}
function translate(source: string, params: Params, locale: Locale, depth: number): string {
  const canonical = messages[source] ? source : exactSources.get(source);
  if (canonical) return render(canonical, params, locale, depth);
  for (const template of templates) {
    const match = template.expression.exec(source);
    if (!match) continue;
    const captured: Params = {};
    template.names.forEach((name, index) => {
      captured[name] = match[index + 1];
    });
    return render(template.source, { ...captured, ...params }, locale, depth);
  }
  return translateMarketLabel(source, getLocaleEntry(locale).base) ?? source;
}
/** Translates presentation text only. Do not pass product names, customer notes or order payloads. */
export function t(source: string, params: Params = {}, locale: Locale = getLocale()): string {
  return translate(source, params, locale, 0);
}
export function number(value: number, locale: Locale = getLocale()): string {
  return Number.isFinite(value) ? new Intl.NumberFormat(intlLocale(locale)).format(value) : '—';
}
/** Currency belongs to the business/order. Language never converts amounts or changes currency. */
export function money(value: number, locale: Locale = getLocale(), currency: Currency = getCurrency()): string {
  return Number.isFinite(value)
    ? new Intl.NumberFormat(intlLocale(locale), {
        style: 'currency',
        currency,
        currencyDisplay: 'code',
        minimumFractionDigits: currency === 'AUD' ? 2 : 0,
        maximumFractionDigits: currency === 'AUD' ? 2 : 0,
      }).format(value / currencyScale(currency))
    : '—';
}
/** Branch reporting keeps the Vietnamese business timezone across all languages. */
export function dateTime(value: string, locale: Locale = getLocale()): string {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '—';
  return new Intl.DateTimeFormat(intlLocale(locale), {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(date);
}
function applyDocumentLanguage() {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = intlLocale(currentLocale);
  document.documentElement.dir = getLocaleEntry(currentLocale).direction;
  document.title = t('POS AU · Không gián đoạn bán hàng');
  document
    .querySelector<HTMLMetaElement>('meta[name="description"]')
    ?.setAttribute('content', t('POS AU — Bán hàng, quản lý chi nhánh và đồng bộ offline.'));
}
function update(value: Locale) {
  const changed = value !== currentLocale;
  currentLocale = value;
  applyDocumentLanguage();
  if (changed) for (const listener of listeners) listener();
}
export function setLocale(value: Locale | string) {
  const locale = normalizeLocale(value);
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, locale);
  } catch {
    /* The selected language still works in memory. */
  }
  update(locale);
}
export function initializeLocale() {
  update(readStoredLocale());
}
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === STORAGE_KEY || event.key === null) update(normalizeLocale(event.newValue));
  });
  applyDocumentLanguage();
}
