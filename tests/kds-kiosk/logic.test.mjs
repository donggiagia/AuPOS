import test from 'node:test';
import assert from 'node:assert/strict';
import {gstIncludedCents,validateRoute,addTicket} from './compiled/kitchen-core.js';

const KITCHEN='11111111-1111-4111-8111-111111111111';
const BAR='22222222-2222-4222-8222-222222222222';
const FINAL='33333333-3333-4333-8333-333333333333';
const PRODUCT='44444444-4444-4444-8444-444444444444';
const TENANT='55555555-5555-4555-8555-555555555555';
const BRANCH='66666666-6666-4666-8666-666666666666';
const SOURCE='77777777-7777-4777-8777-777777777777';

test('10% GST is extracted, not added to listed gross AUD price',()=>{
 assert.equal(gstIncludedCents(1100,1000),100);
 assert.equal(gstIncludedCents(2590,1000),235);
 assert.equal(gstIncludedCents(1100,0),0);
 assert.equal(1100-gstIncludedCents(1100,1000),1000);
});
test('route phases accept two parallel stations then a final assembly',()=>{
 assert.deepEqual(validateRoute([[KITCHEN,BAR],[FINAL]],new Set([KITCHEN,BAR,FINAL])),[[KITCHEN,BAR],[FINAL]]);
});
test('route rejects unknown stations and duplicate parallel assignments',()=>{
 assert.throws(()=>validateRoute([[KITCHEN,'unknown']],new Set([KITCHEN])),/Station/);
 assert.throws(()=>validateRoute([[KITCHEN,KITCHEN]],new Set([KITCHEN])),/Station/);
 assert.throws(()=>validateRoute([],new Set([KITCHEN])),/1 to 5/);
});
test('one ticket yields two parallel tasks followed by one sequential task',async()=>{
 const calls=[];
 const tx={query:async(sql,args)=>{
  calls.push({sql,args});
  if(sql.startsWith('SELECT id,slug FROM kds_stations'))return {rows:[{id:KITCHEN,slug:'kitchen'},{id:BAR,slug:'bar'},{id:FINAL,slug:'finish'}],rowCount:3};
  if(sql.startsWith('SELECT phases FROM kds_product_routes'))return {rows:[{phases:[[KITCHEN,BAR],[FINAL]]}],rowCount:1};
  return {rows:[],rowCount:1};
 }};
 const inserted=await addTicket(tx,{tenantId:TENANT,branchId:BRANCH,source:'kiosk',sourceId:SOURCE,displayNo:'K0000001',serviceType:'takeaway',items:[{productId:PRODUCT,name:'Latte',quantity:2,modifiers:['Oat milk']} ]});
 assert.equal(inserted,true);
 const tasks=calls.filter(c=>c.sql.startsWith('INSERT INTO kds_tasks'));
 assert.equal(tasks.length,3);
 assert.deepEqual(tasks.map(t=>t.args[3]),[0,0,1]);
 const ticket=calls.find(c=>c.sql.startsWith('INSERT INTO kds_tickets'));
 assert.equal(ticket.args[4],SOURCE);
});
test('existing ticket is idempotent, no duplicate item/tasks created',async()=>{
 const calls=[];
 const tx={query:async(sql,args)=>{calls.push({sql,args});if(sql.startsWith('INSERT INTO kds_tickets'))return {rowCount:0,rows:[]};return {rowCount:1,rows:[]};}};
 const inserted=await addTicket(tx,{tenantId:TENANT,branchId:BRANCH,source:'pos',sourceId:SOURCE,displayNo:'AU-CN01-1',serviceType:'dine_in',items:[{productId:PRODUCT,name:'Latte',quantity:1}]});
 assert.equal(inserted,false);
 assert.equal(calls.filter(c=>c.sql.startsWith('INSERT INTO kds_tasks')).length,0);
});
