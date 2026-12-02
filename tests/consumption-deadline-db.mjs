// Isolated PostgreSQL + actual bounded transport; no Supabase/network access.
import {PGlite} from '../tmp/warehouse-db-test/node_modules/@electric-sql/pglite/dist/index.js';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {requestConsumptionRpc} from '../src/consumption-request.mjs';
import {guardSaveRequest} from '../src/guard-recovery-client.mjs';
import {syncPendingIndependently} from '../src/pending-sync.mjs';
const db=new PGlite(),read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const uid='00000000-0000-4000-8000-000000000001',lot='Lot 5 · Girona - Alt Maresme',time='2026-12-02T06:00:00Z';
try {
 // Reuse only the isolated schema fixture, not its assertions or any production data.
 const fixture=read('tests/device-guard-recovery-db.mjs');
 const setup=fixture.slice(fixture.indexOf(' await db.exec(`')+16,fixture.indexOf(' `);'));
 const a=uid,b='00000000-0000-4000-8000-000000000002';
 await db.exec(setup.replaceAll('${a}',a).replaceAll('${b}',b).replaceAll('${lot}',lot));
 const original=read('supabase_stock_olot.sql');
 const start=original.indexOf('create or replace function public.save_guard_consumption('),end=original.indexOf('create or replace function public.receive_central_stock(',start);
 await db.exec(original.slice(start,end).replace('public.save_guard_consumption(','public.save_guard_consumption_authorized_impl('));
 await db.exec(read('sql/device-guard-recovery.sql'));
 await db.exec(read('sql/active-consumption-corrections-v1.sql'));
 await db.query("select set_config('test.uid',$1,false)",[uid]);
 const snapshot=async()=>({stock:(await db.query('select quantity from warehouse_inventory')).rows[0].quantity,
  incidents:(await db.query('select count(*)::int n from incidents')).rows[0].n,
  movements:(await db.query('select count(*)::int n from stock_movements')).rows[0].n});
 let loseResponse=true;const calls=[];
 const client={rpc:(name,args)=>({abortSignal:async()=>{
  calls.push({name,args});
  let result;
  if(name==='save_guard_consumption')result=await db.query('select save_guard_consumption($1,$2,$3,$4::timestamptz,$5::jsonb) id',[args.p_incident_code,args.p_unit,args.p_warehouse,args.p_occurred_at,JSON.stringify(args.p_materials)]);
  else if(name==='save_recovered_guard_consumption')result=await db.query('select save_recovered_guard_consumption($1::uuid,$2,$3,$4,$5::timestamptz,$6::jsonb) id',[args.p_token,args.p_unit,args.p_lot,args.p_guard_code,args.p_occurred_at,JSON.stringify(args.p_materials)]);
  else result=await db.query('select correct_active_guard_consumption($1::uuid,$2,$3,$4,$5::timestamptz,$6::jsonb,$7::jsonb) id',[args.p_token,args.p_unit,args.p_lot,args.p_guard_code,args.p_occurred_at,JSON.stringify(args.p_expected_materials),JSON.stringify(args.p_materials)]);
  if(loseResponse)return new Promise(()=>{});
  return {data:result.rows[0].id,error:null,status:200};
 }})};
 const send=record=>{const r=guardSaveRequest(record,record.unit,record.warehouse);return requestConsumptionRpc(client,async()=>({user:{id:uid}}),r.name,r.args,150);};
 let record={id:'021226',unit:'G453',lot,warehouse:'Camprodon',date:'2026-12-02',guardOccurredAt:time,synced:false,entries:[{materials:{Gasas:3}}]};
 await syncPendingIndependently([record],send);assert.equal(record.synced,false);
 assert.deepEqual(await snapshot(),{stock:97,incidents:1,movements:1});
 record=JSON.parse(JSON.stringify(record));loseResponse=false;
 await syncPendingIndependently([record],send);assert.equal(record.synced,true);
 assert.deepEqual(calls[0],calls[1]);assert.deepEqual(await snapshot(),{stock:97,incidents:1,movements:1});
 // The legacy implementation may append a receipt; assert actual consumption
 // and inventory, not that every receipt/audit table is deduplicated.
 const recovered=(await db.query("select recover_guard_consumption('G453',$1,'021226',$2::timestamptz) data",[lot,time])).rows[0].data;
 record={...record,recoveryToken:recovered.token,serverMaterials:{Gasas:3},entries:[{materials:{Gasas:5}}],synced:false};
 loseResponse=true;await syncPendingIndependently([record],send);assert.equal(record.synced,false);
 assert.deepEqual(await snapshot(),{stock:95,incidents:1,movements:2});
 loseResponse=false;await syncPendingIndependently([record],send);assert.equal(record.synced,true);
 assert.deepEqual(await snapshot(),{stock:95,incidents:1,movements:2});
 record={...record,serverMaterials:{Gasas:5},entries:[{materials:{Gasas:4}}],synced:false};
 loseResponse=true;await syncPendingIndependently([record],send);assert.equal(record.synced,false);
 assert.deepEqual(await snapshot(),{stock:96,incidents:1,movements:3});
 loseResponse=false;await syncPendingIndependently([record],send);assert.equal(record.synced,true);
 assert.deepEqual(await snapshot(),{stock:96,incidents:1,movements:3});
 console.log('PASS isolated PostgreSQL: commit then lost response, reload and retry; normal/recovered/corrected totals keep one incident and do not duplicate stock movements. Local SQL fixture, not installed production verification.');
} finally {await db.close();}
