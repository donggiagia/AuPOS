# POS AU v1.7 — International market localization architecture

Updated: 2026-11-28. **Development addendum** for Claude Code and POS AU owner. Not a commercial localization certification.

## Owner requirement, correct interpretation
- Sell/licenses POS AU internationally, particularly high-income restaurant-software markets, **including Vietnam**.
- Display **country/market flag beside the native language name** in the language selector.
- **Switch currently translated UI immediately** without reload or data reset, including at login, Touch POS, KDS and Kiosk. The same preference should eventually cover Web Manager, Manager Mobile, Online/QR.
- Country/region and language are not identical: e.g., Canadian French `fr-CA` and France French `fr-FR` share the language family but have different regional formats; `en`, `en-US`, `en-GB` are also distinct locale choices. Flag denotes **market/region**, not a language's nationality.
- No language change may change the actual **tenant/branch currency, prices, GST regime, fiscal numbering, payment processor, timestamp or order contents**.

## What was implemented in this code addendum
- `apps/web/src/i18n/locale-catalog.ts`: **61 BCP47-like locale/market choices**, **41 language families**, with 56 distinct country-market flag images at `apps/web/public/flags/`. Default `en` = Australia English, with the existing `pos-au.locale` preference key retained for compatibility; default business currency continues AUD.
- `apps/web/src/components/LanguageSwitcher.tsx`: new searchable touch-friendly country flag picker; marks all new translations `Preview`; works without any network request for flag images.
- `apps/web/src/i18n/runtime.ts`: extend existing `useSyncExternalStore`-based reactive language store to new locales; `html.lang`, `html.dir`; ISO locale-sensitive number/currency/date formatting; values stay unchanged; fallback to the existing English catalog when preview keys are missing.
- `market-messages.ts` + `market-extra.ts` + `market-basics.ts`: **DRAFT translation labels**, not complete production translations. Existing `en`, `vi`, `zh-CN` catalogs preserved. English, Vietnamese and Simplified Chinese are the existing core UI languages; new markets need translation review.
- `apps/web/src/verticals/KioskApp.tsx` and `KdsApp.tsx`: both share the picker and react immediately on supported interface text, no more independently persisted kiosk-only language state. Business data (SKU, notes, product names, order IDs) are NEVER translated automatically.
- `scripts/check-i18n.mjs`: check all codes, flags and draft labels. `scripts/export-i18n-inventory.mjs`: output spreadsheet-compatible phrase matrix and coverage report from actual UI catalogs.

## Supported market coverage vs translation completeness
- **Core languages**: `en`, `vi`, `zh-CN` retain their previous phrase catalog (though still need end-to-end screen-by-screen audit).
- **Preview languages**: other choices appear with flags, reactive formatting, partial draft labels and **English fallback** for missing phrases. The selector visibly marks them `Preview`. Do not call them commercially translated yet.
- Target locales include English AU/US/UK/CA/NZ/SG/IE; Vietnamese; Simplified/Traditional Chinese; Japanese; Korean; German (DE/AT/CH); French (FR/CA/CH/BE); Spanish (ES/US/MX); Italian; Portuguese (PT/BR); Dutch (NL/BE); Swedish; Danish; Norwegian Bokmål; Finnish; Icelandic; Polish; Czech; Slovak; Hungarian; Romanian; Greek; Bulgarian; Croatian; Slovenian; Estonian; Latvian; Lithuanian; Arabic (AE/SA/QA/KW/BH); Hebrew; Turkish; Russian; Ukrainian; Thai; Indonesian; Malay; Hindi; Filipino; Catalan; Luxembourgish. Refer to `locale-catalog.ts` for precise source-of-truth codes.
- **Not a finite statement about every affluent country:** country wealth/market demand changes; the catalog is a product-market starting point and may be expanded by licensed market, not a claim of universal language support.

## Commercial target architecture
1. Replace Vietnamese-source-string translation IDs with stable semantic IDs such as `pos.checkout.pay`, `kds.ticket.ready`, `kiosk.welcome.start`, `auth.pin.prompt`. Retain backwards-compatible adapters through migration. Adopt ICU plural, select, interpolation and date/number capabilities (e.g. FormatJS or i18next with appropriate plugins, subject to normal dependency review).
2. Move locale resources into versioned namespaces: `core`, `auth`, `pos`, `admin`, `manager`, `online`, `qr`, `kds`, `kiosk`, `printer`, `legal`. Precache selected/offline-critical locales safely in each PWA; cache invalidation must not clear unsynced IndexedDB orders.
3. Use a separate `product_translations(product_id,locale,title,description,...)` and category/option localized catalog with explicit branch/channel publishing and a clear fallback policy. Never mutate original product names, fiscal snapshots, modifiers, SKUs or notes when switching staff UI language.
4. Separate **UI locale**, **customer-facing menu locale**, **printed receipt language**, **branch timezone**, **currency**, **legal/tax region**, **business address**, **payment gateway region**, and **financial rounding** into distinct fields/settings. Business has English default + market-specific brand overrides, users may choose preferred language, devices may persist UI locale locally. Determine precedence: per-session override > employee preference > device/branch default > English.
5. Honor right-to-left writing and LTR island tokens for IDs, prices, SKUs, phone numbers, time and payment reference; audit layouts at typical 10–15.6 inch POS, kitchen tablet, kiosk portrait and landscape.
6. Backend API must prefer stable `{ code, messageKey, params }`; localize presentation on clients. `Accept-Language` remains best-effort, not an authorization or pricing input; current API fully localizes only EN/VI/zh-CN.
7. Public QR/online menus should allow language selection before authentication, and generate accessible, search-friendly localized pages where appropriate. Localization must never permit price tampering or change checkout legal disclosures silently.
8. Customer marketing consent, privacy statements, refunds, tax invoices, terms and fiscal rules MUST be independently reviewed for each target jurisdiction before licensing the corresponding country configuration. AU default GST 10% INCLUDED in advertised price when tax unspecified; do not apply AU GST rules globally.
9. Notifications, receipts, thermal ESC/POS drivers, PDFs/CSV exports, emails and translated accessibility labels need independent font/layout/hardware tests. Prefer a font stack licensed for commercial use; never bundle fonts from unrelated tooling without legal review.

## Source-of-truth input artifacts
- `apps/web/src/i18n/{locale-catalog,market-messages,market-extra,market-basics,runtime}.ts`
- `docs/handoff/i18n-translation-inventory.csv`: **530 source UI phrases** x requested language families; blank = not yet translated. The matrix is for Claude Code agents and professional translators, not evidence of production completeness.
- `docs/handoff/i18n-translation-coverage.json` and `i18n-market-audit.json`.
- `apps/web/public/flags/NOTICE.txt` explains attribution of rasterized country flag assets. No font files distributed.

## Required validation commands
```bash
npm ci
npm run i18n:check
npm run i18n:export
npm run typecheck
npm run test
npm run build
```
`npm run i18n:check` proves integrity of catalog/assets only, NOT complete UI translation. Record accurate test status and never equate test success with commercial readiness. Original POS financial/test invariants remain P0.
