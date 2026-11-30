import type { RequestHandler, Response } from 'express';
import { translateApiMessage, type ApiLocale } from '../../../packages/shared/src/i18n-messages.js';

const supported: readonly ApiLocale[] = ['en', 'vi', 'zh-CN'];
function matchLanguage(language: string): ApiLocale | undefined {
  if (/^vi(?:-|$)/i.test(language)) return 'vi';
  if (/^en(?:-|$)/i.test(language)) return 'en';
  // Traditional Chinese translations are not yet available server-side.
  // Fall back to English rather than falsely labeling Simplified as zh-TW/HK.
  if (/^zh-(?:TW|HK|MO)(?:-|$)/i.test(language)) return undefined;
  if (/^zh(?:-|$)/i.test(language)) return 'zh-CN';
  return undefined;
}

/** Bounded, weighted language negotiation. Locale never enters business payloads or hashes. */
export function negotiateLocale(header?: string): ApiLocale {
  if (!header) return 'en';
  const choices = header
    .slice(0, 4096)
    .split(',')
    .map((part, index) => {
      const [language, ...parameters] = part.trim().split(';');
      if (!/^(?:\*|[a-z]{1,8}(?:-[a-z0-9]{1,8})*)$/i.test(language)) return null;
      const quality = parameters.find((value) => /^\s*q\s*=/i.test(value));
      const raw = quality?.split('=')[1]?.trim();
      if (raw !== undefined && !/^(?:0(?:\.\d{0,3})?|1(?:\.0{0,3})?)$/.test(raw)) return null;
      return { language, q: raw === undefined ? 1 : Number(raw), index };
    })
    .filter((choice): choice is { language: string; q: number; index: number } => choice !== null);
  const excluded = new Set(
    choices.filter((choice) => choice.q === 0).map((choice) => matchLanguage(choice.language))
  );
  for (const choice of choices
    .filter((choice) => choice.q > 0)
    .sort((a, b) => b.q - a.q || a.index - b.index)) {
    if (choice.language === '*') return supported.find((locale) => !excluded.has(locale)) ?? 'en';
    const locale = matchLanguage(choice.language);
    if (locale) return locale;
  }
  return 'en';
}

export const localeMiddleware: RequestHandler = (req, res, next) => {
  const locale = negotiateLocale(req.get('Accept-Language'));
  res.locals.locale = locale;
  res.set('Content-Language', locale);
  res.vary('Accept-Language');
  next();
};

export function localizedMessage(res: Response, messageKey: string) {
  const locale: ApiLocale = supported.includes(res.locals.locale) ? res.locals.locale : 'en';
  return { message: translateApiMessage(messageKey, locale), messageKey };
}
