import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {MOBILE_PROFILE_TRANSITION_KEY,readMobileProfileTransition,rememberMobileProfileTransition,forgetMobileProfileTransition,definitiveProfileRejection} from '../src/mobile-profile-transition.mjs';
import {confirmedAuditorProfile} from '../src/auditor-client.mjs';

const source=fs.readFileSync(new URL('../src/AuditorPortal.jsx',import.meta.url),'utf8');
const authorize=source.slice(source.indexOf(' async function authorize(event,'),source.indexOf(' function edit('));
const cancel=source.slice(source.indexOf(' async function cancelSetup(){'),source.indexOf(' async function authorize(event,'));
const target={full_name:'Test Auditor',lot:'Other lot',zone:'Other zone',warehouse_id:'other-central'};
const unitState={version:1,user_id:'same-phone',role:'unit',unit:{unit:'G216',lot:'Other lot',active:true},snapshot:{opaque:'unit-revision-5'},can_switch_to_auditor:true};
const active={...target,user_id:'same-phone',warehouse_name:'Central',revision:4,active:true,verified:true};
function harness(){
 const values=new Map([['cma_unit','G216'],['cma_lot','Other lot'],['cma_unit_checklist_v1','KEEP CONFIG'],['cma_supervisor_vehicle_audits_v1','KEEP AUDITS']]);
 const storage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
 const state={calls:[],verify:0,returns:[],verified:false};
 const env={
  authorizing:{current:false},leaving:{current:false},verifyRun:{current:0},profileNow:{current:null},setupMode:{current:true},
  localStorage:storage,readMobileProfileTransition,rememberMobileProfileTransition,forgetMobileProfileTransition,definitiveProfileRejection,
  currentWork:{current:null},readAudits:()=>[],canRecoverAuditor:()=>false,hasLocalPending:()=>false,
  name:target.full_name,lot:target.lot,zone:target.zone,warehouse:target.warehouse_id,code:'Secret-Only-In-Memory',profile:null,provisional:true,
  beforeAuthorize:()=>'',onAuthorized:()=>{},confirmedAuditorProfile,simulation:true,
  window:{dispatchEvent:()=>{}},crypto,Event,
  call:async(name,args)=>{state.calls.push({name,args});if(name==='get_my_mobile_profile_state')return structuredClone(unitState);return active;},
  setBusy:v=>{state.busy=v;},setVerified:v=>{state.verified=v;},setNotice:v=>{state.notice=v;},setUnitSwitch:v=>{state.switch=v;},
  setProfile:v=>{state.profile=v;},setSetup:v=>{state.setup=v;},setCode:v=>{state.code=v;},auditorError:e=>e.message,
  verify:async()=>{state.verify++;return true;},onCancelSetup:async value=>{state.returns.push(value);},
 };
 const functions=new Function('env',`with(env){${authorize}\n${cancel};return {authorize,cancelSetup};}`)(env);
 return {values,storage,state,env,...functions};
}
const event={preventDefault(){}};

test('transition marker is not a role or credential and malformed storage fails closed',()=>{
 const h=harness();rememberMobileProfileTransition(h.storage,{request_id:'request',expected_snapshot:unitState.snapshot,target:{...target,code:'DO NOT STORE',p_code:'DO NOT STORE'}});
 const marker=readMobileProfileTransition(h.storage);assert.equal(marker.request_id,'request');assert.deepEqual(marker.target,target);
 assert.doesNotMatch(h.values.get(MOBILE_PROFILE_TRANSITION_KEY),/DO NOT STORE|p_code/);
 assert.equal(h.values.get('cma_unit'),'G216');assert.equal(h.values.has('cma_mobile_role_v1'),false);
 h.storage.setItem(MOBILE_PROFILE_TRANSITION_KEY,'broken');assert.deepEqual(readMobileProfileTransition(h.storage),{unreadable:true});
 assert.deepEqual(readMobileProfileTransition({getItem(){throw Error();}}),{unreadable:true});
});
test('opening switch asks explicit scoped confirmation without mutation or marker',async()=>{
 const h=harness(),before=[...h.values];await h.authorize(event);
 assert.deepEqual(h.state.calls.map(c=>c.name),['get_my_mobile_profile_state']);assert.deepEqual([...h.values],before);
 assert.deepEqual(h.state.switch.target,target);assert.equal(h.state.switch.state.unit.unit,'G216');assert.equal(h.state.busy,false);
});
test('confirmed switch persists opaque snapshot before one RPC and never closes a TSNU guard',async()=>{
 const h=harness();await h.authorize(event);const consent=h.state.switch;let resolve;
 h.env.call=async(name,args)=>{h.state.calls.push({name,args});assert.ok(readMobileProfileTransition(h.storage));return new Promise(done=>{resolve=done;});};
 const first=h.authorize(null,consent),second=h.authorize(null,consent);await Promise.resolve();
 assert.equal(h.state.calls.filter(c=>c.name==='switch_my_unit_to_auditor').length,1);
 const request=h.state.calls.at(-1);assert.deepEqual(request.args.p_expected_snapshot,unitState.snapshot);assert.equal(request.args.p_close_unit,undefined);
 assert.equal(h.values.get('cma_unit'),'G216');resolve(active);await Promise.all([first,second]);assert.equal(h.state.verify,1);
 assert.equal(h.values.get('cma_unit_checklist_v1'),'KEEP CONFIG');assert.equal(h.values.get('cma_supervisor_vehicle_audits_v1'),'KEEP AUDITS');
});
test('local pending gate runs again after confirmation and preserves its explanatory message',async()=>{
 const h=harness();await h.authorize(event);const consent=h.state.switch;
 h.env.beforeAuthorize=()=>{throw new Error('Finaliza primero la guardia local.');};await h.authorize(null,consent);
 assert.equal(h.state.notice,'Finaliza primero la guardia local.');assert.equal(h.state.calls.length,1);assert.equal(readMobileProfileTransition(h.storage),null);
});
test('server pending or changed target prevents switch without changing saved work',async()=>{
 const h=harness(),before=[...h.values];h.env.call=async()=>({...unitState,can_switch_to_auditor:false});await h.authorize(event);
 assert.equal(h.state.notice,'MOBILE_UNIT_WORK_PENDING');assert.deepEqual([...h.values],before);
 const other=harness();await other.authorize(event);other.env.zone='Changed zone';await other.authorize(null,other.state.switch);
 assert.equal(other.state.notice,'MOBILE_PROFILE_CHANGED');assert.equal(other.state.calls.length,1);
});
test('wrong code is a definitive rollback; timeout keeps marker and blocks blind resubmission',async()=>{
 for(const message of ['INVALID_AUDITOR_AUTHORIZATION','AUDITOR_REQUEST_TIMEOUT']){
  const h=harness();await h.authorize(event);h.env.call=async(name,args)=>{h.state.calls.push({name,args});throw new Error(message);};
  await h.authorize(null,h.state.switch);assert.equal(h.values.get('cma_unit'),'G216');
  assert.equal(!!readMobileProfileTransition(h.storage),message==='AUDITOR_REQUEST_TIMEOUT');
  if(message==='AUDITOR_REQUEST_TIMEOUT'){const count=h.state.calls.length;await h.authorize(event);assert.equal(h.state.calls.length,count);assert.equal(h.state.notice,'MOBILE_PROFILE_TRANSITION_UNRESOLVED');}
 }
});
test('malformed mutation response is ambiguous even when local validation says warehouse mismatch',async()=>{
 const h=harness();await h.authorize(event);h.env.call=async()=>({active:true});await h.authorize(null,h.state.switch);
 assert.equal(h.state.notice,'AUDITOR_WAREHOUSE_MISMATCH');assert.ok(readMobileProfileTransition(h.storage));assert.equal(h.values.get('cma_unit'),'G216');
});
test('storage quota prevents every authorization mutation',async()=>{
 const h=harness();await h.authorize(event);h.storage.setItem=()=>{throw Error('quota');};await h.authorize(null,h.state.switch);
 assert.equal(h.state.calls.length,1);assert.equal(h.state.notice,'MOBILE_PROFILE_STORAGE_FAILED');
});
test('untouched provisional cancel including offline does not read server or remove local data',async()=>{
 for(const profile of [null,{...active,active:false}]){
  const h=harness(),before=[...h.values];h.env.profile=profile;h.env.call=async()=>{throw Error('AUDITOR_OFFLINE');};await h.cancelSetup();
  assert.deepEqual(h.state.returns,[null]);assert.deepEqual([...h.values],before);assert.equal(h.state.verify,0);
 }
});
test('legacy inactive cancel reads current unit but never calls leave or authorization',async()=>{
 const h=harness(),before=[...h.values];h.env.provisional=false;h.env.profile={...active,active:false};await h.cancelSetup();
 assert.deepEqual(h.state.calls.map(c=>c.name),['get_my_mobile_profile_state']);assert.equal(h.state.returns[0].role,'unit');assert.deepEqual([...h.values],before);
});
test('unknown outcome cancellation reconciles server, offline preserves marker, committed auditor verifies',async()=>{
 for(const outcome of ['offline','unit','auditor']){
  const h=harness();rememberMobileProfileTransition(h.storage,{request_id:'request',expected_snapshot:unitState.snapshot,target});
  h.env.call=async()=>{if(outcome==='offline')throw Error('AUDITOR_OFFLINE');return {...unitState,role:outcome};};await h.cancelSetup();
  assert.equal(h.state.verify,outcome==='auditor'?1:0);assert.equal(h.state.returns.length,outcome==='unit'?1:0);
  assert.equal(h.values.get('cma_unit'),'G216');if(outcome==='offline')assert.ok(readMobileProfileTransition(h.storage));
 }
});
test('different UUID or conflict cannot adopt another phone profile',async()=>{
 for(const state of [{...unitState,user_id:'other-phone'},{...unitState,role:'conflict'}]){
  const h=harness();h.env.profile={...active,active:false};h.env.call=async()=>state;await h.authorize(event);
  assert.match(h.state.notice,/LOCAL_AUTH_SESSION_MISSING|MOBILE_PROFILE_CONFLICT/);assert.equal(readMobileProfileTransition(h.storage),null);
 }
});
