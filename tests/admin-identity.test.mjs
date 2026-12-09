import test from 'node:test';
import assert from 'node:assert/strict';
import {adminAccessLabel,canManageDevices,canManageAuditors,canCorrectConsumption,canReadSystemStatus,managementLots} from '../src/admin-report-access.mjs';
import {adminEventActor,fetchNamedDeviceHistory} from '../src/admin-identity.mjs';
test('named profiles display their own name without changing any capabilities',()=>{
 for(const [role,name] of [['owner','Fran Suarez'],['owner','Zoraida'],['reports_viewer','SOTS-CAP PICORNELL'],['supervisor','Supervisión Olot'],['logistics','Logística']]){
  const old={role,zone:role==='supervisor'?'Olot':null};const named={...old,display_name:name};
  assert.equal(adminAccessLabel(named),name);
  for(const f of [canManageDevices,canManageAuditors,canCorrectConsumption,canReadSystemStatus])assert.equal(f(old),f(named));
  assert.deepEqual(managementLots(old,['Lot 5','Lot 7','Lot 10']),managementLots(named,['Lot 5','Lot 7','Lot 10']));
 }
 assert.equal(adminAccessLabel({role:'owner'}),'Propietario');
});
test('history uses recorded name and never fabricates authors on historical rows',()=>{
 assert.equal(adminEventActor({actor_name:'Fran Suarez',actor_role:'owner'}),'Fran Suarez');
 assert.equal(adminEventActor({actor_role:'owner'}),'owner');
 assert.equal(adminEventActor({actor_role:'supervisor',actor_zone:'Olot'}),'supervisor · Olot');
 assert.equal(adminEventActor({}),'No registrado');
});
test('compatible history endpoint does not retry permission, network or unknown failures',async()=>{
 for(const error of [null,{code:'42501',message:'denied'},{code:'PGRST202',message:'another function missing'},{code:'NETWORK',message:'offline'}]){
  const calls=[];const result={data:[],error};const got=await fetchNamedDeviceHistory({rpc:async n=>{calls.push(n);return result;}});
  assert.equal(got,result);assert.equal(calls.length,1);
 }
 const calls=[];await fetchNamedDeviceHistory({rpc:async n=>{calls.push(n);return {error:n.endsWith('named_v1')?{code:'PGRST202',message:'list_device_authorization_audit_named_v1 not found'}:null};}});
 assert.deepEqual(calls,['list_device_authorization_audit_named_v1','list_device_authorization_audit_for_admin']);
});
