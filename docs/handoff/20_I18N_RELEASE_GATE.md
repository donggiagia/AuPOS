# International commercialization — translation QA release gate (POS AU)

**Status: OPEN / NOT APPROVED.** This is a checklist for each locale/market, not an attestation of completion.

## Work packages for the Claude Code localization agent
1. `I18N-001`: Establish root locale catalog + country flags + global reactive selector across current React routes. **Code foundation in this addendum**, tests/environment must still be verified.
2. `I18N-002`: Export all existing source keys, migrate to stable namespaced message IDs; implement missing string detection, CI coverage >=100% for market before claiming availability, pluralization/interpolation/HTML escaping.
3. `I18N-003`: Complete translation for each requested base language with native-speaker validation. Use `i18n-translation-inventory.csv`; fill blanks, verify meanings in retail/POS payment contexts, synchronize JSON resources and versioned caches. Every `Preview` becomes `core` only after approval, not because a flag option exists.
4. `I18N-004`: Integrate session/device/employee language priority, Kiosk and KDS; propagate to Windows Touch POS build, Web Manager, Manager Mobile, Online/QR public routes, notification jobs, receipt templates, PDFs/export, and customer notifications.
5. `I18N-005`: Database per-product translation and channel fallback, localized images/promo descriptions, search normalization (accented Latin, CJK, Arabic), SKU stable.
6. `I18N-006`: Complete RTL/LTR and touch/print accessibility tests for Arabic/Hebrew; multiple widths and orientation; long-language overflow (German/Finnish), unicode search, screenreader semantics, offline locale persistence.
7. `I18N-007`: Market-specific legal/payment/tax onboarding with signed owner and professional compliance review; language change must never change tenant business rules.
8. `I18N-008`: End-to-end commercial review by language/market (staff workflow, kitchen station, cashier, cancel/refund, manager review, kiosk and online QR receipt, error notifications).

## Per-market acceptance checklist
- [ ] Every UI string in auth, touch, manager, admin, online/QR, KDS, kiosk translated and reviewed (including errors, warnings, dialogs, empty state, alt/ARIA and prompts).
- [ ] App changes language instantly without page refresh, logout, loss of entered credentials, cart, guest/seat assignment, receipts or unsynced outbox.
- [ ] Preference survives restart and offline; employee/device/branch precedence tested, no cross-tenant data leakage.
- [ ] Country flag asset displays locally on Windows, Linux, Android and iOS, including offline; native name + region visually distinguished.
- [ ] CJK, accented characters and RTL text render correctly; IDs, SKUs and money protected with appropriate bidirectional isolation.
- [ ] Date, time, number, units, currency symbol display by locale; **amount/currency/tax source from business/ledger remains unchanged**.
- [ ] Product name/description translated only when approved localized catalog exists; customer notes, employee names, stored transaction strings unchanged.
- [ ] Long labels/large text/touch targets/screen reader/keyboard listbox navigation verified.
- [ ] Printer 50/80mm, paper KDS/kiosk order number, manager notifications, legal receipts and exports tested on real hardware.
- [ ] Market tax invoices, country/region-specific legal statements and data-retention/payment terms approved separately.
- [ ] When locale bundle is missing/corrupt: English fallback and visible diagnostic, never missing price or blank action button.
- [ ] Every commercial locale's human QA sign-off documented (reviewer, build hash, effective date, screenshots and issues).

## Source QA baseline
Existing English/Vietnamese/Simplified-Chinese catalog contains ~530 source keys (the inventory generator reports the exact number). Current preview market files contain **only a small subset** of these source keys. Do NOT advertise all 61 locales as complete or accept owner money in those markets on localization grounds alone. Prior commercial P0 financial and database gates still apply.

## Required runtime invariants
- Switching `en` → `ja-JP` → `ar-AE` → `fr-CA` → `vi` updates screen labels and `html.lang/dir` synchronously. Restart restores the last selection in local storage. No refetch or new monetary quote is triggered solely by changing locale.
- Locale switching does NOT change cart line UUIDs, product prices, tax BPS, GST-inclusive flags, order IDs, payment state, sales ledger or physical kitchen routing.
- Kiosk cannot claim paid order due to localization/race/reload; maintain pilot financial flags.
