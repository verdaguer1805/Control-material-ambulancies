import test from 'node:test';
import assert from 'node:assert/strict';
import {createOperabilityReader} from '../src/operability-reads.mjs';
const lot='Lot 5',unit='G450';
const state={verified:true,lot,unit,zone:'Olot',active:null};

test('hour of minute status reads does not fetch fleet; catalog is on demand and coalesced',async()=>{
 let now=0;const calls=[];
 const reader=createOperabilityReader({lot,unit,now:()=>now,rpc:async(name,args)=>{calls.push({name,args});return {...state,...(name==='get_my_unit_operability'?{vehicles:[{vehicle:'5439'}]}:{})};}});
 for(let i=0;i<60;i++){now=i*60000;await Promise.all([reader.readStatus(),reader.readStatus(),reader.readStatus()]);}
 assert.equal(calls.length,60);assert.ok(calls.every(c=>c.name==='get_my_unit_operability_status'));
 assert.deepEqual(await reader.readCatalog(),[{vehicle:'5439'}]);await reader.readCatalog();
 assert.equal(calls.filter(c=>c.name==='get_my_unit_operability').length,1);
 now+=300000;await reader.readCatalog();assert.equal(calls.filter(c=>c.name==='get_my_unit_operability').length,2);
 assert.ok(calls.every(c=>c.args.p_expected_lot===lot&&c.args.p_expected_unit===unit));
});

test('missing new RPC falls back to existing response once without weakening authorization',async()=>{
 let now=0,probes=0,legacy=0;
 const reader=createOperabilityReader({lot,unit,now:()=>now,rpc:async name=>{
  if(name.endsWith('_status')){probes++;throw {code:'PGRST202',message:'missing function'};}
  legacy++;return {...state,vehicles:[]};
 }});
 await reader.readStatus();now=60000;await reader.readStatus();assert.equal(probes,1);assert.equal(legacy,2);
 for(const message of ['DEVICE_NOT_AUTHORIZED','Failed to fetch','OPERABILITY_SCOPE_CHANGED']){
  const calls=[];const blocked=createOperabilityReader({lot,unit,rpc:async name=>{calls.push(name);throw new Error(message);}});
  await assert.rejects(blocked.readStatus(),new RegExp(message));assert.deepEqual(calls,['get_my_unit_operability_status']);
 }
});

test('scope is checked before caching, and confirmed writes invalidate previous status',async()=>{
 let active=null;
 const reader=createOperabilityReader({lot,unit,rpc:async()=>({...state,active})});
 assert.equal((await reader.readStatus()).active,null);
 active={id:'open',lot,unit};reader.invalidateStatus();assert.equal((await reader.readStatus()).active.id,'open');
 const foreign=createOperabilityReader({lot,unit,rpc:async()=>({...state,lot:'Other lot'})});
 await assert.rejects(foreign.readStatus(),/SCOPE_CHANGED/);await assert.rejects(foreign.readCatalog(),/SCOPE_CHANGED/);
});
