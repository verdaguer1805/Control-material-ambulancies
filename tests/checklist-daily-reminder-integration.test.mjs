import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {beginChecklistAttempt,confirmChecklistAttempt,readChecklistPending} from '../public/checklists/checklist-pending.js';
import {DAILY_REMINDER_RECEIPTS_KEY,readDailyReminderState} from '../public/checklists/checklist-daily-reminder.js';
const memory=()=>{const m=new Map();return {get length(){return m.size;},key:i=>[...m.keys()][i],getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};};
const scope={lot:'Test lot',zone:'Test zone',unit:'G450',type:'SVB',vehicle:'5439',guardCode:'291126',guardStartedAt:'2026-11-29T06:00:00Z'};
const receivedAt='2026-11-29T10:04:00Z';

test('only the matching validated server confirmation writes optional scoped reminder metadata',()=>{
 const storage=memory(),old=beginChecklistAttempt(storage,scope),current=beginChecklistAttempt(storage,scope);
 assert.equal(confirmChecklistAttempt(storage,old,receivedAt),false);
 assert.equal(storage.getItem(DAILY_REMINDER_RECEIPTS_KEY),null);
 assert.throws(()=>confirmChecklistAttempt(storage,current,null));
 assert.equal(storage.getItem(DAILY_REMINDER_RECEIPTS_KEY),null);
 assert.equal(confirmChecklistAttempt(storage,current,receivedAt),true);
 assert.equal(readChecklistPending(storage,scope),null);
 assert.equal(readDailyReminderState(storage,scope),'confirmed');
});

test('optional reminder quota failure cannot block confirmation or retain a false pending warning',()=>{
 for(const type of ['SVB','BP','TSNU']){
  const storage=memory(),actual={...scope,type},attempt=beginChecklistAttempt(storage,actual);
  const set=storage.setItem;storage.setItem=(key,value)=>{if(key===DAILY_REMINDER_RECEIPTS_KEY)throw new Error('QuotaExceededError');set(key,value);};
  assert.equal(confirmChecklistAttempt(storage,attempt,receivedAt),true);
  assert.equal(readChecklistPending(storage,actual),null);
 }
});

test('corrupt optional reminder metadata is preserved without breaking a real submission',()=>{
 const storage=memory(),attempt=beginChecklistAttempt(storage,scope);
 storage.setItem(DAILY_REMINDER_RECEIPTS_KEY,'{broken');
 assert.equal(confirmChecklistAttempt(storage,attempt,receivedAt),true);
 assert.equal(storage.getItem(DAILY_REMINDER_RECEIPTS_KEY),'{broken');
 assert.equal(readChecklistPending(storage,scope),null);
 assert.equal(readDailyReminderState(storage,scope),'unknown');
});

test('controller does not poll, navigate, submit or call a remote service',()=>{
 const source=fs.readFileSync(new URL('../src/checklist-daily-reminder-controller.mjs',import.meta.url),'utf8');
 assert.doesNotMatch(source,/\bfetch\s*\(|\.rpc\s*\(|setInterval\s*\(|location\.(?:assign|replace)|\bPushManager\b|requestPermission\s*\(/);
 for(const token of ['pagehide','visibilitychange','destroy()','observer?.disconnect()','catch{close();failed=true;}'])assert(source.includes(token));
 assert.match(source,/emphasis\.textContent='ENVIAR'/);
 assert.match(source,/button\.textContent='Aceptar'/);
 assert(source.includes('background:#ffdc45;color:#16323a'));
});

test('worker integration uses authorization and real consumption lock, without using consumption sent as checklist sent',()=>{
 const main=fs.readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8');
 const line=main.split('\n').find(row=>row.includes('<ChecklistDailyReminder'));
 assert.match(line,/!isSupervisorMaterial\(currentUnit\)/);
 assert.match(line,/authorized=\{deviceAuth.checked&&deviceAuth.authorized\}/);
 assert.match(line,/isBusy=\{\(\)=>consumptionOperationRef.current\}/);
 assert.match(line,/tick=\{guardTick\}/);
 assert.doesNotMatch(line,/status/);
 const bp=fs.readFileSync(new URL('../src/BpUnitChecklist.jsx',import.meta.url),'utf8');
 assert.match(bp,/data-checklist-active=\{open\|\|busy\?'true':undefined\}/);
 const sw=fs.readFileSync(new URL('../public/sw.js',import.meta.url),'utf8');
 assert(sw.includes('"./checklists/checklist-daily-reminder.js"'));
});

test('inoperability forms, submission and offline pending communications take priority even outside the viewport',()=>{
 const operability=fs.readFileSync(new URL('../src/UnitOperability.jsx',import.meta.url),'utf8');
 assert.match(operability,/data-unit-operability-active=\{dialog\|\|busy\|\|pending.length>0\?'true':undefined\}/);
 const controller=fs.readFileSync(new URL('../src/checklist-daily-reminder-controller.mjs',import.meta.url),'utf8');
 assert(controller.includes(`if(doc.querySelector('[data-unit-operability-active="true"]'))return true;`));
 assert.match(controller,/attributeFilter:\[[^\]]*'data-unit-operability-active'/);
 const main=fs.readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8');
 assert.match(main,/React.Suspense fallback=\{<div className="unit-header" data-unit-operability-active="true">/);
});
