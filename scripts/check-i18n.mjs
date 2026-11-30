/** Read-only localization QA; run `npm run i18n:check`. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createContext, runInContext } from 'node:vm';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const ts = require('typescript');
function loadModule(file, cache = new Map()) {
  const absolute = path.resolve(root, file);
  if (cache.has(absolute)) return cache.get(absolute);
  const source = fs.readFileSync(absolute, 'utf8');
  const transformed = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    fileName: absolute,
    reportDiagnostics: true,
  });
  assert.deepEqual(transformed.diagnostics ?? [], [], `TypeScript parse of ${file}`);
  const exports = {};
  cache.set(absolute, exports);
  const localRequire = (id) => id.startsWith('.')
    ? loadModule(path.relative(root, path.resolve(path.dirname(absolute), `${id}.ts`)), cache)
    : require(id);
  const sandbox = createContext({ exports, require: localRequire, Object, Map, Set, Error });
  runInContext(transformed.outputText, sandbox, { filename: absolute });
  return exports;
}
const catalog = loadModule('apps/web/src/i18n/locale-catalog.ts');
const market = loadModule('apps/web/src/i18n/market-messages.ts');
const extras = loadModule('apps/web/src/i18n/market-extra.ts');
const basics = loadModule('apps/web/src/i18n/market-basics.ts');
const options = catalog.LOCALE_OPTIONS;
assert(options.length >= 55, 'Expected broad high-income market list');
assert.equal(new Set(options.map(v => v.code)).size, options.length, 'Duplicate locale code');
assert.equal(options[0].code, 'en', 'Default must remain English (Australia)');
assert(['en','vi','zh-CN'].every(c => options.some(v => v.code === c && v.coverage === 'core')));
for (const entry of options) {
  const flag = path.join(root, 'apps/web/public/flags', `${entry.country}.png`);
  assert(fs.existsSync(flag), `Missing offline flag: ${entry.code} -> ${flag}`);
  assert(fs.statSync(flag).size > 100, `Empty flag: ${flag}`);
  assert(['ltr','rtl'].includes(entry.direction));
  assert(['core','preview'].includes(entry.coverage));
  assert(!entry.market.includes('<'), 'Untrusted HTML in catalog');
}
const baseLanguages = new Set(options.map(v => v.base));
const supportedDraftBases = [...baseLanguages].filter(b => market.marketMessages[b] || basics.marketBasics[b]);
assert(supportedDraftBases.length >= 25, 'Market-language drafts unexpectedly missing');
assert.equal(market.translateMarketLabel('Sign in','fr'), 'Connexion');
assert.equal(market.translateMarketLabel('Welcome','zh-Hant'), '歡迎');
assert.equal(market.translateMarketLabel('Sign in','vi'), 'Đăng nhập');
assert.equal(market.translateMarketLabel('Password','ar'), 'كلمة المرور');
const numbers = ['en','vi','zh-CN','ja-JP','fr-FR','de-DE','ar-AE','he-IL','hi-IN'];
for (const code of numbers) {
  assert(new Intl.NumberFormat(catalog.intlLocale(code)).format(12345));
  assert(new Intl.NumberFormat(catalog.intlLocale(code), { currency:'AUD',style:'currency' }).format(25.9));
}
const overview = {
  marketLocaleOptions: options.length,
  distinctFlags: new Set(options.map(v => v.country)).size,
  distinctBaseLanguages: baseLanguages.size,
  languagesWithDraftCoreLabels: supportedDraftBases.length,
  partialBaseLanguageGlossaries: Object.keys(basics.marketBasics).length,
  draftCoreKeys: market.marketTranslationKeys.length,
  draftKioskKdsKeys: extras.marketExtraKeys.length,
  coreCatalogLocales: options.filter(o => o.coverage === 'core').map(o => o.code),
  note: 'Draft translations need native-speaker/legal/payment-context QA before commercial enablement',
};
console.log(JSON.stringify(overview,null,2));
const snapshots = path.join(root, 'docs/handoff/i18n-market-audit.json');
fs.mkdirSync(path.dirname(snapshots), { recursive:true });
fs.writeFileSync(snapshots, JSON.stringify(overview,null,2)+'\n');
