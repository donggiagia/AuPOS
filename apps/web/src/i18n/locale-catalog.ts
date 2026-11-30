/**
 * POS AU market locales. A language is not a country; the flag indicates the
 * example market/region chosen by the user. Never infer tax, currency, legal
 * jurisdiction, tenant or branch from this UI-only value.
 * `core` = existing VI/EN/ZH core catalog; `preview` = partial draft, not
 * approved for commercial launch until the full translation QA gate passes.
 */
export type LocaleEntry = {
  code: string;
  nativeName: string;
  market: string;
  country: string;
  base: string;
  direction: 'ltr' | 'rtl';
  coverage: 'core' | 'preview';
};
const m = (
  code: string, nativeName: string, market: string, country: string,
  base: string, direction: 'ltr' | 'rtl' = 'ltr',
  coverage: 'core' | 'preview' = 'preview'
): LocaleEntry => ({ code, nativeName, market, country, base, direction, coverage });

export const LOCALE_OPTIONS: readonly LocaleEntry[] = Object.freeze([
  m('en', 'English', 'Australia', 'au', 'en', 'ltr', 'core'),
  m('en-US', 'English', 'United States', 'us', 'en'),
  m('en-GB', 'English', 'United Kingdom', 'gb', 'en'),
  m('en-CA', 'English', 'Canada', 'ca', 'en'),
  m('en-NZ', 'English', 'New Zealand', 'nz', 'en'),
  m('en-SG', 'English', 'Singapore', 'sg', 'en'),
  m('en-IE', 'English', 'Ireland', 'ie', 'en'),
  m('vi', 'Tiếng Việt', 'Việt Nam', 'vn', 'vi', 'ltr', 'core'),
  m('zh-CN', '简体中文', '中国', 'cn', 'zh-Hans', 'ltr', 'core'),
  m('zh-TW', '繁體中文', '台灣', 'tw', 'zh-Hant'),
  m('zh-HK', '繁體中文', '香港', 'hk', 'zh-Hant'),
  m('ja-JP', '日本語', '日本', 'jp', 'ja'),
  m('ko-KR', '한국어', '대한민국', 'kr', 'ko'),
  m('de-DE', 'Deutsch', 'Deutschland', 'de', 'de'),
  m('de-AT', 'Deutsch', 'Österreich', 'at', 'de'),
  m('de-CH', 'Deutsch', 'Schweiz', 'ch', 'de'),
  m('fr-FR', 'Français', 'France', 'fr', 'fr'),
  m('fr-CA', 'Français', 'Canada', 'ca', 'fr'),
  m('fr-CH', 'Français', 'Suisse', 'ch', 'fr'),
  m('fr-BE', 'Français', 'Belgique', 'be', 'fr'),
  m('es-ES', 'Español', 'España', 'es', 'es'),
  m('es-US', 'Español', 'Estados Unidos', 'us', 'es'),
  m('es-MX', 'Español', 'México', 'mx', 'es'),
  m('it-IT', 'Italiano', 'Italia', 'it', 'it'),
  m('pt-PT', 'Português', 'Portugal', 'pt', 'pt'),
  m('pt-BR', 'Português', 'Brasil', 'br', 'pt'),
  m('nl-NL', 'Nederlands', 'Nederland', 'nl', 'nl'),
  m('nl-BE', 'Nederlands', 'België', 'be', 'nl'),
  m('sv-SE', 'Svenska', 'Sverige', 'se', 'sv'),
  m('da-DK', 'Dansk', 'Danmark', 'dk', 'da'),
  m('nb-NO', 'Norsk bokmål', 'Norge', 'no', 'nb'),
  m('fi-FI', 'Suomi', 'Suomi', 'fi', 'fi'),
  m('is-IS', 'Íslenska', 'Ísland', 'is', 'is'),
  m('pl-PL', 'Polski', 'Polska', 'pl', 'pl'),
  m('cs-CZ', 'Čeština', 'Česko', 'cz', 'cs'),
  m('sk-SK', 'Slovenčina', 'Slovensko', 'sk', 'sk'),
  m('hu-HU', 'Magyar', 'Magyarország', 'hu', 'hu'),
  m('ro-RO', 'Română', 'România', 'ro', 'ro'),
  m('el-GR', 'Ελληνικά', 'Ελλάδα', 'gr', 'el'),
  m('bg-BG', 'Български', 'България', 'bg', 'bg'),
  m('hr-HR', 'Hrvatski', 'Hrvatska', 'hr', 'hr'),
  m('sl-SI', 'Slovenščina', 'Slovenija', 'si', 'sl'),
  m('et-EE', 'Eesti', 'Eesti', 'ee', 'et'),
  m('lv-LV', 'Latviešu', 'Latvija', 'lv', 'lv'),
  m('lt-LT', 'Lietuvių', 'Lietuva', 'lt', 'lt'),
  m('ar-AE', 'العربية', 'الإمارات العربية المتحدة', 'ae', 'ar', 'rtl'),
  m('ar-SA', 'العربية', 'السعودية', 'sa', 'ar', 'rtl'),
  m('ar-QA', 'العربية', 'قطر', 'qa', 'ar', 'rtl'),
  m('ar-KW', 'العربية', 'الكويت', 'kw', 'ar', 'rtl'),
  m('ar-BH', 'العربية', 'البحرين', 'bh', 'ar', 'rtl'),
  m('he-IL', 'עברית', 'ישראל', 'il', 'he', 'rtl'),
  m('tr-TR', 'Türkçe', 'Türkiye', 'tr', 'tr'),
  m('ru-RU', 'Русский', 'Россия', 'ru', 'ru'),
  m('uk-UA', 'Українська', 'Україна', 'ua', 'uk'),
  m('th-TH', 'ไทย', 'ประเทศไทย', 'th', 'th'),
  m('id-ID', 'Bahasa Indonesia', 'Indonesia', 'id', 'id'),
  m('ms-MY', 'Bahasa Melayu', 'Malaysia', 'my', 'ms'),
  m('hi-IN', 'हिन्दी', 'भारत', 'in', 'hi'),
  m('fil-PH', 'Filipino', 'Pilipinas', 'ph', 'fil'),
  m('ca-ES', 'Català', 'Espanya', 'es', 'ca'),
  m('lb-LU', 'Lëtzebuergesch', 'Lëtzebuerg', 'lu', 'lb'),
]);
export const LOCALES: readonly string[] = Object.freeze(LOCALE_OPTIONS.map(({ code }) => code));
export type Locale = string;
const catalog = new Map(LOCALE_OPTIONS.map(entry => [entry.code, entry]));
export const getLocaleEntry = (value: string): LocaleEntry => catalog.get(value) ?? LOCALE_OPTIONS[0];
export const isSupportedLocale = (value: unknown): value is Locale => typeof value === 'string' && catalog.has(value);
/** Intl locale is a presentation choice, not the store's business region. */
export const intlLocale = (locale: string): string => locale === 'en' ? 'en-AU' : locale === 'vi' ? 'vi-VN' : locale;
export const displayName = (entry: LocaleEntry): string => `${entry.nativeName} · ${entry.market}`;
