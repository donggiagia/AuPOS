# AUD / GST inclusive / promotions / settlement contract

## Owner's rule
AUD default, English default. For a product with no tax selection, inherit branch default **10% GST included in advertised price**. Explicit `GST_FREE` means rate 0; custom tax codes optional. Validate Australian taxability separately: many basic foods may be GST-free and need owner/accountant classification. Do not blanket-set all food products taxable without review.

## Financial invariants
- Currency values stored as integer cents for AUD; no binary float persistent calculations.
- `gross = net + included_gst`, `payable gross` already includes GST (do not add tax on top).
- GST 10% included amount `round_to_cent(gross * 10/110)` = `round_to_cent(gross / 11)`; deterministic invoice/line rounding strategy chosen once and documented, especially discounts/surcharges.
- Example AUD 11.00 -> gross 1100¢, GST 100¢, net 1000¢, amount customer pays 1100¢. Mixed GST/GST-free lines calculated separately.
- Never change historical receipts after a pricing code migration. Track `price_version`, `tax_code`, `price_mode`, `discount_snapshot`, `tax_amount` and original `currency` for every line.
- Refunds relate to original payment records and original GST, and cannot exceed captured/settled balance. Credit notes and ATO-compliant tax invoice/ABN details require acceptance.
- Cash rounding to nearest AUD $0.05 if branch enables it applies to final CASH SETTLEMENT, not original item price/tax; card totals to cent. Record rounding adjustment separately.
- Discounts, service charges, Sunday/public holiday surcharges, delivery fees, gratuities and merchant fees need explicit tax-treatment rules. Do not invent tax treatment from screenshot.

## Mandatory test cases
| Case | Expected |
|---|---|
| Listed 1100¢, default GST included 10% | GST=100¢, payable=1100¢ |
| Listed 1100¢, explicitly GST_FREE | GST=0¢, payable=1100¢ |
| Two units / different variants | independent line snapshots / deterministic rounding |
| 0¢ product or 0¢ modifier | defined business validation; no NaN/negative |
| Mixed GST and GST-free | sum taxable lines separately, correct invoice breakdown |
| Offline price snapshot accepted after refresh | idem quote rules, customer not double-charged |
| Cash total 1002¢, rounding enabled | payment due rounded 1000¢, rounding=-2¢; ledger preserves original gross |
| Card total 1002¢ | payment due 1002¢ |
| Retry payment callback identical event | one payment only; correct remaining balance |
| Legacy VND receipt in historical database | original amount/currency preserved, never relabelled AUD |

## Known current bug
`apps/api/src/security.ts` has legacy `priceLines` computing tax exclusive. `apps/web/src/App.tsx` also assumes exclusive in some paths. Kiosk uses `gstIncludedCents` separately. A commercial fix requires one shared business price engine + migration; changing only the UI tax label is invalid.
