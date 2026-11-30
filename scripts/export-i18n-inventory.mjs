/** Generates a review spreadsheet-compatible CSV from the real source catalogs.
 * Run after npm ci: `npm run i18n:export`. This exports UI phrases only.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const require=createRequire(import.meta.url);
const ts=require('typescript');
const cache=new Map();
function load(file){
 const abs=path.resolve(root,file);if(cache.has(abs))return cache.get(abs);
 const out={};cache.set(abs,out);
 const js=ts.transpileModule(fs.readFileSync(abs,'utf8'),{fileName:abs,compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
 const localRequire=(id)=>id.startsWith('.')?load(path.relative(root,path.resolve(path.dirname(abs),id+'.ts'))):require(id);
 (new Function('exports','require',js))(out,localRequire);
 return out;
}
const catalogs=[
 ['packages/shared/src/i18n-messages.ts','apiMessages'],
 ['apps/web/src/i18n/client-messages.ts','clientMessages'],
 ['apps/web/src/i18n/ui-messages.ts','uiMessages'],
 ['apps/web/src/i18n/printing-messages.ts','printingMessages'],
 ['apps/web/src/printing/messages.ts','printMessages']
];
const entries={};for(const [file,key] of catalogs)Object.assign(entries,load(file)[key]);
const m=load('apps/web/src/i18n/market-messages.ts');
const options=load('apps/web/src/i18n/locale-catalog.ts').LOCALE_OPTIONS;
const languages=[...new Set(options.map(x=>x.base))].filter(x=>!['en','vi','zh-Hans'].includes(x));
const columns=['source_vi','english','zh_CN',...languages];
const csvCell=x=>'"'+String(x??'').replace(/"/g,'""')+'"';
const lines=[columns.map(csvCell).join(',')];
const filled=Object.fromEntries(languages.map(k=>[k,0]));
for(const [key,item] of Object.entries(entries).sort((a,b)=>a[0].localeCompare(b[0],'vi'))){
 const en=item.en??key;
 const row=[key,en,item['zh-CN']??''];
 for(const language of languages){const value=m.translateMarketLabel(en,language)||'';row.push(value);if(value)filled[language]++;}
 lines.push(row.map(csvCell).join(','));
}
const output=path.join(root,'docs/handoff/i18n-translation-inventory.csv');
fs.writeFileSync(output,'\uFEFF'+lines.join('\r\n')+'\r\n','utf8');
const report={sourceMessages:Object.keys(entries).length,regionalLocaleOptions:options.length,distinctLanguages:languages.length+3,
 draftCounts:filled,notes:'Blank cells require native-speaker translation and approval. This inventory does not certify completion.'};
fs.writeFileSync(path.join(root,'docs/handoff/i18n-translation-coverage.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({sourceMessages:report.sourceMessages,markets:options.length,output:path.relative(root,output),draftMax:Math.max(...Object.values(filled)),draftMin:Math.min(...Object.values(filled))},null,2));
