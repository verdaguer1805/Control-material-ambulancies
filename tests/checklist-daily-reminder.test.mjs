import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {dailyReminderScope,dailyReminderKey,rememberDailyReminderReceipt,readDailyReminderState,isDailyReminderAcknowledged,acknowledgeDailyReminder,DAILY_REMINDER_RECEIPTS_KEY,DAILY_REMINDER_ACKNOWLEDGED_KEY} from '../public/checklists/checklist-daily-reminder.js';

const config={lot:'Lot 5 · Girona - Alt Maresme',zone:'Olot',unit:'G450',service:'TSU',checklist:'SVB',shift:'07:00'};
const now='2026-11-29T10:00:00Z',scope=dailyReminderScope(config,new Date(now));
function storage(initial=[]){const data=new Map(initial);return {get length(){return data.size;},key:index=>[...data.keys()][index]??null,getItem:key=>data.has(key)?data.get(key):null,setItem:(key,value)=>data.set(key,String(value)),removeItem:key=>data.delete(key),data};}
const state=(store=storage(),value=scope)=>readDailyReminderState(store,value);
const bpScope={...scope,type:'BP',unit:'BP50'};
const bpKey=(value=bpScope,vehicle='5132')=>'cma_bp_review_v1:'+JSON.stringify([value.lot,value.zone,value.unit,value.guardCode,vehicle]);
function pending(store,value=scope,overrides={}){const row={...value,vehicle:'5439',attemptId:'attempt-1',reason:'connection',...overrides};store.setItem('cma_checklist_pending_v1:'+JSON.stringify(['lot','zone','unit','type','guardCode','vehicle'].map(field=>row[field])),JSON.stringify(row));return row;}
function svbLegacy(store,value=scope){store.setItem('cma_svb_checklist_context_v1',JSON.stringify({...value,checklist:'SVB'}));store.setItem(`cma_svb_submitted_v1:${value.unit}:${value.guardCode}:5439`,now);}

test('Madrid 11:00 threshold is inclusive for SVB, 4x4, VIR and BP',()=>{
 assert.equal(dailyReminderScope(config,new Date('2026-11-29T09:59:59Z')),null);
 assert.equal(scope.guardCode,'291126');assert.equal(scope.guardStartedAt,'2026-11-29T06:00:00.000Z');
 for(const [checklist,type] of [['SVB','SVB'],['SVB 4x4','SVB'],['VIR','VIR'],['Polivalente','BP'],['BP','BP']])assert.equal(dailyReminderScope({...config,checklist},new Date(now)).type,type);
});
test('Madrid summer, winter and DST boundary days use local 11:00',()=>{
 for(const [day,utcHour] of [['2026-03-28',10],['2026-03-29',9],['2026-10-24',9],['2026-10-25',10]]){
  const due=new Date(`${day}T${String(utcHour).padStart(2,'0')}:00:00Z`);
  assert.equal(dailyReminderScope(config,new Date(+due-1)),null,day);
  assert.ok(dailyReminderScope(config,due),day);
 }
});
test('after midnight keeps yesterday guard and its 11:00 eligibility',()=>{
 assert.deepEqual(dailyReminderScope(config,new Date('2026-11-29T23:30:00Z')),scope);
 assert.equal(dailyReminderScope(config,new Date('2026-11-30T05:30:00Z')),null,'upcoming checklist is not a reminder target');
 assert.equal(dailyReminderScope(config,new Date('2026-11-30T06:30:00Z')),null,'new guard has not reached 11:00');
});
test('09:00 guards stop at checklist cutoff and never remind overnight',()=>{
 const daytime={...config,shift:'09:00'};
 assert.ok(dailyReminderScope(daytime,new Date('2026-11-29T18:59:59Z')));
 assert.equal(dailyReminderScope(daytime,new Date('2026-11-29T19:00:00Z')),null);
 assert.equal(dailyReminderScope(daytime,new Date('2026-11-29T23:30:00Z')),null);
});
test('only configured TSU unit roles and supported checklists qualify',()=>{
 for(const patch of [{service:'TSNU'},{role:'auditor'},{role:'supervisor'},{role:'admin'},{checklist:'Logística'},{shift:'10:00'},{lot:''},{zone:''},{unit:''},{unit:'Material supervisor · Olot'},{unit:'SUPERVISOR_OLOT'}])assert.equal(dailyReminderScope({...config,...patch},new Date(now)),null);
 assert.equal(dailyReminderScope(config,new Date('invalid')),null);assert.equal(dailyReminderScope(),null);assert.equal(dailyReminderScope(null),null);
});
test('scope key uses lot, zone, unit, checklist family and precise guard start',()=>{
 const key=dailyReminderKey(scope);assert.ok(key);
 for(const patch of [{lot:'Another lot'},{zone:'Blanes'},{unit:'G451'},{type:'BP'},{guardStartedAt:'2026-11-29T07:00:00.000Z'}])assert.notEqual(dailyReminderKey({...scope,...patch}),key);
 assert.equal(dailyReminderKey({...scope,guardStartedAt:'2026-11-29T07:00:00+01:00'}),key);
 assert.equal(dailyReminderKey({...scope,guardCode:'301126'}),'');assert.equal(dailyReminderKey(null),'');
});
test('receipt and acknowledgement are separate, idempotent and survive reopen',()=>{
 const store=storage();assert.equal(state(store),'unconfirmed');assert.equal(isDailyReminderAcknowledged(store,scope),false);
 assert.equal(acknowledgeDailyReminder(store,scope),true);const ack=store.getItem(DAILY_REMINDER_ACKNOWLEDGED_KEY);
 assert.equal(acknowledgeDailyReminder(store,scope),true);assert.equal(store.getItem(DAILY_REMINDER_ACKNOWLEDGED_KEY),ack);
 assert.equal(isDailyReminderAcknowledged(store,scope),true);assert.equal(state(store),'unconfirmed');
 assert.equal(rememberDailyReminderReceipt(store,scope,now),true);const receipt=store.getItem(DAILY_REMINDER_RECEIPTS_KEY);
 assert.equal(rememberDailyReminderReceipt(store,scope,now),true);assert.equal(store.getItem(DAILY_REMINDER_RECEIPTS_KEY),receipt);
 assert.equal(state(storage([...store.data])),'confirmed');
});
test('same names across lots, zones and next guard never share ack or receipt',()=>{
 const store=storage();acknowledgeDailyReminder(store,scope);rememberDailyReminderReceipt(store,scope,now);
 for(const other of [{...scope,lot:'Lot 3'},{...scope,zone:'Girona'},{...scope,unit:'G413'},{...scope,type:'BP'},dailyReminderScope(config,new Date('2026-11-30T10:00:00Z'))]){assert.equal(state(store,other),'unconfirmed');assert.equal(isDailyReminderAcknowledged(store,other),false);}
});
test('ledgers are bounded to 64 and never edit unrelated operational data',()=>{
 const store=storage([['answers','keep'],['stock','keep'],['cma_bp_review_v1:unrelated','keep']]);
 for(let n=0;n<80;n++){const next={...scope,unit:`G${n}`};assert.equal(rememberDailyReminderReceipt(store,next,now),true);assert.equal(acknowledgeDailyReminder(store,next),true);}
 assert.equal(JSON.parse(store.getItem(DAILY_REMINDER_RECEIPTS_KEY)).entries.length,64);
 assert.equal(JSON.parse(store.getItem(DAILY_REMINDER_ACKNOWLEDGED_KEY)).entries.length,64);
 for(const key of ['answers','stock','cma_bp_review_v1:unrelated'])assert.equal(store.getItem(key),'keep');
});
test('only timestamp-shaped confirmations are accepted; failures do not erase ledger',()=>{
 const store=storage();rememberDailyReminderReceipt(store,scope,now);const before=store.getItem(DAILY_REMINDER_RECEIPTS_KEY);
 for(const value of [null,'','1','2026-11-29','bad',42])assert.equal(rememberDailyReminderReceipt(store,scope,value),false);
 assert.equal(store.getItem(DAILY_REMINDER_RECEIPTS_KEY),before);
});
test('unreadable or malformed storage fails closed without throwing or overwrite',()=>{
 for(const broken of [{get length(){throw new Error('blocked');}},{length:1,key(){throw new Error('blocked');}},{length:0,getItem(){throw new Error('blocked');}}])assert.equal(state(broken),'unknown');
 const unreadable={getItem(){throw new Error('blocked');},setItem(){throw new Error('blocked');}};
 assert.equal(isDailyReminderAcknowledged(unreadable,scope),true);assert.equal(acknowledgeDailyReminder(unreadable,scope),false);assert.equal(rememberDailyReminderReceipt(unreadable,scope,now),false);
 const store=storage([[DAILY_REMINDER_RECEIPTS_KEY,'{broken'],[DAILY_REMINDER_ACKNOWLEDGED_KEY,'[]']]);
 assert.equal(state(store),'unknown');assert.equal(isDailyReminderAcknowledged(store,scope),true);
 assert.equal(rememberDailyReminderReceipt(store,scope,now),false);assert.equal(store.getItem(DAILY_REMINDER_RECEIPTS_KEY),'{broken');
});
test('quota failure is nonthrowing, does not acknowledge, and preserves previous receipts',()=>{
 const store=storage();rememberDailyReminderReceipt(store,scope,now);const before=[...store.data];
 store.setItem=()=>{throw new Error('QuotaExceededError');};
 assert.equal(acknowledgeDailyReminder(store,scope),false);assert.equal(isDailyReminderAcknowledged(store,scope),false);
 assert.equal(rememberDailyReminderReceipt(store,{...scope,unit:'G451'},now),false);assert.deepEqual([...store.data],before);assert.equal(state(store),'confirmed');
});
test('ledger rows with invalid dates, duplicate scope or oversize arrays are uncertain',()=>{
 for(const entries of [[{...scope,receivedAt:'bad'}],[{...scope,receivedAt:now},{...scope,receivedAt:now}],Array.from({length:65},(_,n)=>({...scope,unit:`G${n}`,receivedAt:now}))])assert.equal(state(storage([[DAILY_REMINDER_RECEIPTS_KEY,JSON.stringify({version:1,entries})]])),'unknown');
});
test('current guard pending send wins over cached or legacy confirmation',()=>{
 const store=storage();rememberDailyReminderReceipt(store,scope,now);svbLegacy(store);pending(store);
 assert.equal(state(store),'pending-sync');
 const other=storage();pending(other,{...scope,guardCode:'281126',guardStartedAt:'2026-11-28T06:00:00Z'});assert.equal(state(other),'unconfirmed');
 for(const patch of [{lot:'Other lot'},{zone:'Blanes'},{unit:'G451'},{type:'BP'}]){const isolated=storage();pending(isolated,{...scope,...patch});assert.equal(state(isolated),'unconfirmed');}
});
test('corrupt relevant pending record is unknown and is never removed',()=>{
 const store=storage();const row=pending(store,scope,{attemptId:''});const before=[...store.data];rememberDailyReminderReceipt(store,scope,now);
 assert.equal(state(store),'unknown');assert.equal(store.getItem(before[0][0]),JSON.stringify(row));
 assert.equal(state(storage([[PENDING_PREFIX_FOR_TEST(),'{}']])),'unknown');
});
function PENDING_PREFIX_FOR_TEST(){return 'cma_checklist_pending_v1:not-json';}
test('SVB old marker is uncertain even with an exact current context',()=>{
 const marker=`cma_svb_submitted_v1:${scope.unit}:${scope.guardCode}:5439`;
 assert.equal(state(storage([[marker,now]])),'unknown');
 const store=storage();svbLegacy(store);assert.equal(state(store),'unknown');
 for(const patch of [{lot:'Other lot'},{zone:'Blanes'},{unit:'G451'},{guardCode:'281126',guardStartedAt:'2026-11-28T06:00:00Z'},{guardStartedAt:'2026-11-29T07:00:00Z'}]){store.setItem('cma_svb_checklist_context_v1',JSON.stringify({...scope,...patch}));assert.equal(state(store),'unknown');}
 store.setItem('cma_svb_checklist_context_v1','{bad');assert.equal(state(store),'unknown');
 store.setItem('cma_svb_checklist_context_v1','{}');assert.equal(state(store),'unknown');
});
test('legacy context rebinding cannot invent a confirmation for another lot',()=>{
 const store=storage();svbLegacy(store);const next={...scope,lot:'Lot 3',zone:'Other zone'};
 store.setItem('cma_svb_checklist_context_v1',JSON.stringify(next));
 assert.equal(state(store,next),'unknown');
 assert.equal(state(store,dailyReminderScope(config,new Date('2026-11-30T10:00:00Z'))),'unconfirmed');
});
test('proper scoped server receipt supersedes old ambiguous or malformed markers',()=>{
 const store=storage();svbLegacy(store);
 store.setItem(`cma_svb_submitted_v1:${scope.unit}:${scope.guardCode}:5439`,'true');assert.equal(state(store),'unknown');
 rememberDailyReminderReceipt(store,scope,now);assert.equal(state(store),'confirmed');
 pending(store);assert.equal(state(store),'pending-sync');
});
test('BP legacy confirmation uses exact scope/start, not current catalog completeness',()=>{
 const store=storage();store.setItem(bpKey(),JSON.stringify({...bpScope,vehicle:'5132',answers:{},confirmedAt:now}));
 assert.equal(state(store,bpScope),'confirmed');assert.equal(state(store,{...bpScope,lot:'Other lot'}),'unconfirmed');
 pending(store,bpScope,{vehicle:'5132'});assert.equal(state(store,bpScope),'pending-sync');
});
test('BP draft with missing receipt is unconfirmed; malformed scope/date is uncertain',()=>{
 const store=storage();store.setItem(bpKey(),JSON.stringify({...bpScope,vehicle:'5132',answers:{}}));assert.equal(state(store,bpScope),'unconfirmed');
 for(const patch of [{guardStartedAt:'2026-11-29T07:00:00Z'},{lot:'Wrong'},{confirmedAt:'bad'}]){store.setItem(bpKey(),JSON.stringify({...bpScope,vehicle:'5132',...patch}));assert.equal(state(store,bpScope),'unknown');}
});
test('helper cannot issue RPCs, schedule polling or mutate operational entries',()=>{
 const source=readFileSync(new URL('../public/checklists/checklist-daily-reminder.js',import.meta.url),'utf8');
 assert.doesNotMatch(source,/\bfetch\s*\(|\.rpc\s*\(|setInterval\s*\(|setTimeout\s*\(|removeItem\s*\(|\.clear\s*\(/);
 const writes=[];const store=storage();const original=store.setItem;store.setItem=(key,value)=>{writes.push(key);original(key,value);};
 acknowledgeDailyReminder(store,scope);rememberDailyReminderReceipt(store,scope,now);state(store);assert.deepEqual(writes,[DAILY_REMINDER_ACKNOWLEDGED_KEY,DAILY_REMINDER_RECEIPTS_KEY]);
});
