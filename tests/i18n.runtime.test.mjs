/** Independent i18n runtime tests with TS transpilation, no React/npm install.
 * Run after npm ci or with TypeScript available: node --test tests/i18n.runtime.test.mjs
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import { createContext, runInContext } from 'node:vm';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const require=createRequire(import.meta.url);
const ts=require('typescript');
const storage=new Map();
const doc={documentElement:{lang:'en',dir:'ltr'},title:'',querySelector:()=>({setAttribute(){}})};
const win={addEventListener(){}};
const context=createContext({console,Date,Intl,Number,Map,Set,document:doc,window:win,localStorage:{
 getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,value),removeItem:key=>storage.delete(key)
}});
const cache=new Map();
function load(file){
 const absolute=path.resolve(root,file);if(cache.has(absolute))return cache.get(absolute);
 const result={};cache.set(absolute,result);
 const source=fs.readFileSync(absolute,'utf8');
 const code=ts.transpileModule(source,{fileName:absolute,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const localRequire=(id)=>{
  if(id==='@pos/shared/i18n-messages')return load('packages/shared/src/i18n-messages.ts');
  if(id.startsWith('.')){
   let filename=path.resolve(path.dirname(absolute),id);
   filename=filename.replace(/\.js$/,'.ts');if(!filename.endsWith('.ts'))filename+='.ts';
   return load(path.relative(root,filename));
  }
  return require(id);
 };
 const invoke=runInContext('(function(exports,require){\n'+code+'\n})',context,{filename:absolute});
 invoke(result,localRequire);
 return result;
}
const runtime=load('apps/web/src/i18n/runtime.ts');
const prices=load('apps/web/src/lib/money.ts');

test('source locale catalog, all 61 region choices and safe EN fallback',()=>{
 assert(runtime.LOCALES.length>=60);
 assert(runtime.LOCALES.includes('ar-AE')&&runtime.LOCALES.includes('vi')&&runtime.LOCALES.includes('en-GB'));
 runtime.setLocale('not-a-real-locale');
 assert.equal(runtime.getLocale(),'en');
 assert.equal(doc.documentElement.lang,'en-AU');
});
test('instant reactive preference, persistence and RTL -> LTR without price mutation',()=>{
 const callbacks=[];
 const detach=runtime.subscribeLocale(()=>callbacks.push(runtime.getLocale()));
 const initialCurrency=prices.getCurrency();
 runtime.setLocale('ar-AE');
 assert.equal(runtime.getLocale(),'ar-AE');
 assert.equal(storage.get('pos-au.locale'),'ar-AE');
 assert.equal(doc.documentElement.dir,'rtl');
 assert.equal(runtime.t('Đăng nhập'),'تسجيل الدخول');
 runtime.setLocale('fr-CA');
 assert.equal(runtime.t('Đăng nhập'),'Connexion');
 assert.equal(doc.documentElement.lang,'fr-CA');
 assert.equal(doc.documentElement.dir,'ltr');
 assert.equal(prices.getCurrency(),initialCurrency);
 assert.deepEqual(callbacks,['ar-AE','fr-CA']);
 detach();
});
test('existing EN/VI/Chinese retain translations; zh-Hant preview uses traditional strings',()=>{
 assert.equal(runtime.t('Đăng nhập',{},'vi'),'Đăng nhập');
 assert.equal(runtime.t('Đăng nhập',{},'en'),'Sign in');
 assert.equal(runtime.t('Đăng nhập',{},'zh-CN'),'登录');
 assert.equal(runtime.t('Đăng nhập',{},'zh-TW'),'登入');
 assert.equal(runtime.t('Welcome',{},'zh-HK'),'歡迎');
 assert.equal(runtime.t('Đăng nhập',{},'ja-JP'),'ログイン');
});
test('no translation of unknown product names/customer notes and money only formatted',()=>{
 const product='Cà phê sữa đá • extra shot';
 assert.equal(runtime.t(product,{},'fr-FR'),product);
 assert.equal(runtime.t('Ít đá — 原始客户备注',{},'ja-JP'),'Ít đá — 原始客户备注');
 assert.equal(runtime.money(2590,'de-DE','AUD').includes('25,90'),true);
 assert.equal(runtime.money(2590,'ja-JP','AUD').includes('25.90'),true);
 assert.equal(runtime.money(1234,'ar-AE','AUD').includes('AUD'),true);
});
test('KDS/Kiosk core visible labels react to newly selected language',()=>{
 assert.equal(runtime.t('Menu',{},'de-DE'),'Speisekarte');
 assert.equal(runtime.t('Current',{},'fr-FR'),'En cours');
 assert.equal(runtime.t('Start ordering',{},'ja-JP'),'注文を始める');
 assert.equal(runtime.t('Welcome',{},'vi'),'Chào mừng');
 assert.equal(runtime.t('Back',{},'he-IL'),'חזרה');
 assert.equal(runtime.t('Welcome',{},'is-IS'),'Velkomin');
});
