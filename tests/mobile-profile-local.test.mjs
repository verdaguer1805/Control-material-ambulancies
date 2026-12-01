import test from 'node:test';
import assert from 'node:assert/strict';
import {unitProfileTransitionIssue,unsentSelectedMaterials,returnFromAuditorSetup,commitVerifiedAuditorRoute} from '../src/mobile-profile-local.mjs';

const uid='11111111-2222-4333-8444-555555555555',lot='Lot 5 · Girona - Alt Maresme';
function storage(seed={}){
 const values=new Map(Object.entries(seed).map(([k,v])=>[k,typeof v==='string'?v:JSON.stringify(v)]));
 return {getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,String(v)),removeItem:k=>values.delete(k),key:i=>[...values.keys()][i]??null,get length(){return values.size;},snapshot:()=>[...values]};
}
const state=()=>({version:1,user_id:uid,role:'unit',unit:{active:true,unit:'G450',lot,authorization_version:1,current_version:1}});
const base=()=>({'cma_unit':'G450','cma_lot':lot,'cma_unit_checklist_v1':{unit:'G450',lot,zone:'Olot',shift:'07:00'},'cma_authorized_auth_identity_v1':{unit:'G450',userId:uid}});

test('opening/cancelling untouched auditor setup keeps every unit key byte-for-byte, also offline',()=>{
 const s=storage({...base(),'cma_records':[{synced:true,entries:[{materials:{Gasa:2}}]}]});const before=s.snapshot();
 returnFromAuditorSetup(s,null,{provisional:true});assert.deepEqual(s.snapshot(),before);
 assert.throws(()=>returnFromAuditorSetup(s,null,{provisional:true,unresolved:true}),/UNCONFIRMED/);
});
test('legacy incorrect auditor route restores only verified matching unit metadata and keeps all work',()=>{
 const s=storage({...base(),'cma_mobile_role_v1':'auditor','cma_records':[{id:'old',entries:[{materials:{Gasa:2}}]}],'cma_bp_review_v1:old':{answers:{x:'issue'},notes:{x:'keep'}}});
 const records=s.getItem('cma_records'),bp=s.getItem('cma_bp_review_v1:old');
 returnFromAuditorSetup(s,state());assert.equal(s.getItem('cma_mobile_role_v1'),null);assert.equal(s.getItem('cma_unit'),'G450');
 assert.equal(s.getItem('cma_records'),records);assert.equal(s.getItem('cma_bp_review_v1:old'),bp);
 assert.equal(JSON.parse(s.getItem('cma_device_authorization_v1')).lot,lot);
});
test('fresh confirmation rejects foreign identity, different unit/lot, wrong version and conflicts without changing anything',()=>{
 for(const change of [s=>s.user_id='foreign',s=>s.role='conflict',s=>s.unit.lot='other',s=>s.unit.unit='G413',s=>s.unit.current_version=2]){
  const s=storage(base()),before=s.snapshot(),remote=state();change(remote);
  assert.throws(()=>returnFromAuditorSetup(s,remote));assert.deepEqual(s.snapshot(),before);
 }
});
test('verified supervisor label maps back to machine configuration without inventing scope',()=>{
 const s=storage({...base(),'cma_unit_checklist_v1':{unit:'SUPERVISOR_OLOT',lot,zone:'Olot'}}),remote=state();remote.unit.unit='Material Supervisor · Olot';
 returnFromAuditorSetup(s,remote);assert.equal(s.getItem('cma_unit'),'SUPERVISOR_OLOT');
});
test('adopting active auditor requires a verified matching identity and never erases operational history',()=>{
 const s=storage({...base(),'cma_records':[{synced:true}],'cma_checklist_pending_v1:x':{answers:{a:'ok'}}});
 const before=s.snapshot();const profile={user_id:uid,active:true,verified:true,revision:3,full_name:'Marc',lot,zone:'Olot',warehouse_id:'lot5_olot_central'};
 assert.throws(()=>commitVerifiedAuditorRoute(s,{...profile,verified:false}));assert.deepEqual(s.snapshot(),before);
 commitVerifiedAuditorRoute(s,profile);assert.equal(s.getItem('cma_mobile_role_v1'),'auditor');assert.equal(s.getItem('cma_unit'),'Auditor · Olot · Marc');
 assert.equal(s.getItem('cma_records'),'[{"synced":true}]');assert.equal(s.getItem('cma_checklist_pending_v1:x'),'{"answers":{"a":"ok"}}');
});
test('partial metadata write failure rolls back verified-route adoption',()=>{
 const s=storage(base()),before=s.snapshot(),write=s.setItem;let fail=true;
 s.setItem=(k,v)=>{if(k==='cma_lot'&&fail){fail=false;throw new Error('quota');}write(k,v);};
 assert.throws(()=>commitVerifiedAuditorRoute(s,{user_id:uid,active:true,verified:true,revision:3,full_name:'Marc',lot,zone:'Olot',warehouse_id:'central'}),/quota/);
 assert.deepEqual(s.snapshot(),before);
});
test('read-only unit transition gate protects every durable outbox and pending operational draft',()=>{
 const cases=[{'cma_records':[{synced:false}]},{'cma_tsnu_outbox_v1':[{}]},{'cma_tsnu_active_shift_v1':{id:'shift'}},{'cma_checklist_pending_v1:a':{}},{'cma_supervisor_unsent_v1:a:b':{Gasa:1}},{'cma_unit_operability_v1:a:b':{pending:[{}]}},{'cma_unit_operability_v1:a:b':{pending:[],confirmed:{active:true}}},{'cma_supervisor_vehicle_audits_v1':[{supervisor:'SUPERVISOR_OLOT'}]},{'cma_bp_review_v1:old':{answers:{x:'ok'}}},{'cma_svb_right_wall_mobile_test_v1:G450:011226:5439':{x:'issue'}}];
 for(const seed of cases){const s=storage(seed),before=s.snapshot();assert.ok(unitProfileTransitionIssue(s),JSON.stringify(seed));assert.deepEqual(s.snapshot(),before);}
});
test('supervisor selections remain pending across days and profile checks never delete them',()=>{
 const s=storage({'cma_supervisor_unsent_v1:other:unit':{Gasa:5},'cma_supervisor_unsent_meta_v1:other:unit':{version:1,guardCode:'010100'},'cma_supervisor_unsent_v1:legacy:unit':{Gasa:3}}),before=s.snapshot();
 assert.ok(unitProfileTransitionIssue(s));assert.deepEqual(s.snapshot(),before);
});
test('malformed protected data fails closed without deleting it',()=>{
 for(const seed of [{'cma_records':'{'},{'cma_tsnu_outbox_v1':'{}'},{'cma_unit_operability_v1:a:b':'invalid'},{'cma_bp_review_v1:x':'{"answers":[]}'}]){
  const s=storage(seed),before=s.snapshot();assert.ok(unitProfileTransitionIssue(s));assert.deepEqual(s.snapshot(),before);
 }
});
test('completed old catalogs do not need new items marked before switching; changed old answers do',()=>{
 const s=storage({'cma_bp_review_v1:old':{answers:{old:'ok'},notes:{old:''},confirmedAt:'2026-11-01',sentSnapshot:JSON.stringify([['old','ok','']])}});
 assert.equal(unitProfileTransitionIssue(s),'');const value=JSON.parse(s.getItem('cma_bp_review_v1:old'));value.answers.old='issue';s.setItem('cma_bp_review_v1:old',JSON.stringify(value));assert.ok(unitProfileTransitionIssue(s));
 const suffix='G450:011226:5439',svb=storage({['cma_svb_right_wall_mobile_test_v1:'+suffix]:{old:'ok'},['cma_svb_submitted_v1:'+suffix]:'yes',['cma_svb_sent_snapshot_v1:'+suffix]:{right:{old:'ok'},_template:{version:0}}});
 assert.equal(unitProfileTransitionIssue(svb),'');svb.setItem('cma_svb_right_wall_mobile_test_v1:'+suffix,'{"old":"issue"}');assert.ok(unitProfileTransitionIssue(svb));
});
test('same auditor pending work is retained for recovery, not confused with unit pending work',()=>{
 const s=storage({'cma_supervisor_vehicle_audits_v1':[{supervisor:'Auditor · Olot · Marc',answers:{a:'ok'}}],'cma_auditor_material_draft_v1':{Gasa:1}}),before=s.snapshot();
 assert.equal(unitProfileTransitionIssue(s),'');assert.deepEqual(s.snapshot(),before);
});
test('unit selection compares with daily confirmed total without zero-key false positives',()=>{
 assert.equal(unsentSelectedMaterials({Gasa:2,Old:0},{Gasa:2}),false);assert.equal(unsentSelectedMaterials({Gasa:3},{Gasa:2}),true);assert.ok(unitProfileTransitionIssue(storage(),{selected:true}));
});
