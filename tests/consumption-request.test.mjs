import test from 'node:test';
import assert from 'node:assert/strict';
import {createClient} from '@supabase/supabase-js';
import {requestConsumptionRpc, CONSUMPTION_WAIT_MS, isConsumptionTransportError} from '../src/consumption-request.mjs';
import {syncPendingIndependently} from '../src/pending-sync.mjs';
import {guardSaveRequest} from '../src/guard-recovery-client.mjs';
import {appendSupervisorConsumption,supervisorDraft} from '../src/supervisor-consumption.mjs';

const session=async()=>({user:{id:'local-only'}});
const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};};
const stub=work=>({rpc:(name,args)=>({abortSignal:signal=>work(name,args,signal)})});
const pending=()=>({id:'021226',unit:'G450',lot:'Lot 5',warehouse:'Olot',date:'2026-12-02',time:'07:00',guardOccurredAt:'2026-12-02T06:00:00Z',synced:false,entries:[{materials:{Gasas:2}}]});

test('consumption deadline is 20 seconds; normal errors retain their identity',async()=>{
 assert.equal(CONSUMPTION_WAIT_MS,20000);
 const denied={message:'DEVICE_NOT_AUTHORIZED'};
 await assert.rejects(requestConsumptionRpc(stub(async()=>({error:denied,status:400})),session,'save',{},100),e=>e===denied);
 for(const status of [0,429,503])
  await assert.rejects(requestConsumptionRpc(stub(async()=>({error:{message:'unavailable'},status})),session,'save',{},100),isConsumptionTransportError);
});

test('authentication timeout releases the caller and never starts a late RPC',async()=>{
 const auth=deferred();let calls=0;
 await assert.rejects(requestConsumptionRpc(stub(async()=>{calls++;return {data:true};}),()=>auth.promise,'save',{},10),/CONSUMPTION_REQUEST_TIMEOUT/);
 auth.resolve({user:{id:'local'}});await new Promise(r=>setImmediate(r));
 assert.equal(calls,0);
});

test('lost response aborts once, keeps pending, ignores late success and retry uses exact same payload after reload',async()=>{
 const response=deferred(),started=deferred();let signal;const calls=[];
 const client=stub(async(name,args,s)=>{calls.push({name,args});signal=s;started.resolve();return response.promise;});
 const record=pending(),request=guardSaveRequest(record,record.unit,record.warehouse);
 const attempt=syncPendingIndependently([record],()=>requestConsumptionRpc(client,session,request.name,request.args,20));
 await started.promise;const result=await attempt;
 assert.equal(signal.aborted,true);assert.equal(result.failed.length,1);assert.equal(record.synced,false);
 response.resolve({data:'server-committed',error:null});await new Promise(r=>setImmediate(r));
 assert.equal(record.synced,false);
 const reloaded=JSON.parse(JSON.stringify(record));
 const retry=guardSaveRequest(reloaded,reloaded.unit,reloaded.warehouse);
 assert.deepEqual(retry,request);
 await syncPendingIndependently([reloaded],()=>requestConsumptionRpc(stub(async(name,args)=>{calls.push({name,args});return {data:'same-server-record'};}),session,retry.name,retry.args,100));
 assert.equal(reloaded.synced,true);assert.deepEqual(calls[0],calls[1]);
});

test('timeout stops the batch without touching later records and a new attempt can succeed',async()=>{
 const records=[pending(),{...pending(),id:'031226'}];let calls=0;
 const first=await syncPendingIndependently(records,()=>{calls++;return requestConsumptionRpc(stub(()=>new Promise(()=>{})),session,'save',{},10);});
 assert.equal(calls,1);assert.equal(first.synced.length,0);assert.ok(first.stopped);assert.equal(records[1].lastSyncError,undefined);
 const retry=await syncPendingIndependently(records,()=>requestConsumptionRpc(stub(async()=>({data:true})),session,'save',{},100));
 assert.equal(retry.synced.length,2);
});

test('supervisor pending batch is not cleared or added twice after timeout and reload',async()=>{
 const base={...pending(),unit:'Material Supervisor · Olot',synced:true,entries:[{materials:{Gasas:3}}]};
 const record={...base,...appendSupervisorConsumption(base,{Gasas:2},'2026-12-02T09:00:00Z'),synced:false};
 const request=guardSaveRequest(record,record.unit,record.warehouse);
 await syncPendingIndependently([record],()=>requestConsumptionRpc(stub(()=>new Promise(()=>{})),session,request.name,request.args,10));
 const reopened=JSON.parse(JSON.stringify(record));
 assert.deepEqual(supervisorDraft(reopened),{Gasas:2});
 assert.deepEqual(guardSaveRequest(reopened,reopened.unit,reopened.warehouse),request);
 assert.equal(request.args.p_materials.Gasas,5);
 assert.throws(()=>appendSupervisorConsumption(reopened,{Gasas:2},'later'),/PENDING/);
});

test('installed Supabase SDK uses AbortSignal and succeeds on next request, without network access',async()=>{
 let calls=0;let firstSignal;
 const client=createClient('https://local-test.invalid','dummy',{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:async(url,init)=>{
  calls++;
  if(calls===1){firstSignal=init.signal;return new Promise((resolve,reject)=>init.signal.addEventListener('abort',()=>reject(new DOMException('Aborted','AbortError')),{once:true}));}
  return new Response(JSON.stringify('same-id'),{status:200,headers:{'Content-Type':'application/json'}});
 }}});
 await assert.rejects(requestConsumptionRpc(client,session,'save_guard_consumption',{p_materials:{Gasas:2}},20),/CONSUMPTION_REQUEST_TIMEOUT/);
 assert.equal(firstSignal.aborted,true);
 const result=await requestConsumptionRpc(client,session,'save_guard_consumption',{p_materials:{Gasas:2}},100);
 assert.equal(result.data,'same-id');assert.equal(calls,2);
});
