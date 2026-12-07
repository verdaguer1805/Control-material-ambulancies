import test from 'node:test';
import assert from 'node:assert/strict';
import {hasLotManagement,canManageDevices,canManageAuditors,managementLots,isReportsOnlyAccess,canReadAdminReports,canCorrectConsumption,canReadSystemStatus,adminAccessLabel} from '../src/admin-report-access.mjs';
import {canAccessWarehouseScope,canManageWarehouseMinimums,WAREHOUSE_DEPLOYMENTS} from '../src/warehouse-config.mjs';
import {TSNU_FLEET_ADDITIONS,tsnuAddedUnits} from '../src/tsnu-fleet-additions.mjs';
const lot='Lot 5 · Girona - Alt Maresme';
const pic={role:'reports_viewer',management_lot:lot,can_manage_inventory:true,can_manage_devices:true};
test('named delegation: every Lot 5 zone, no other lot or owner capabilities',()=>{
 assert.equal(canManageDevices(pic),true);assert.equal(canManageAuditors(pic),true);
 assert.equal(isReportsOnlyAccess(pic),false);assert.equal(canReadAdminReports(pic),true);
 assert.equal(canCorrectConsumption(pic),false);assert.equal(canReadSystemStatus(pic),false);
 assert.equal(adminAccessLabel(pic),'SOTS-CAP PICORNELL');
 for(const zone of ['Olot','Girona','Figueres','Blanes']){
  assert.equal(canAccessWarehouseScope(pic,{lot,zone}),true);
  assert.equal(canManageWarehouseMinimums(pic,{lot,zone}),true);
  for(const other of ['Lot 7','Lot 10',''])assert.equal(canAccessWarehouseScope(pic,{lot:other,zone}),false);
 }
 assert.deepEqual(managementLots(pic,[lot,'Lot 7','Lot 10']),[lot]);
});
test('missing capabilities fail closed; existing roles unchanged',()=>{
 for(const value of [null,{}, {role:'reports_viewer'}, {...pic,management_lot:''},{...pic,can_manage_devices:'true'}])assert.equal(canManageDevices(value),false);
 const viewer={role:'reports_viewer'};
 assert.equal(isReportsOnlyAccess(viewer),true);assert.equal(canManageAuditors(viewer),false);
 assert.equal(canAccessWarehouseScope(viewer,{lot,zone:'Olot'}),false);
 assert.equal(hasLotManagement({...pic,role:'supervisor'},'inventory'),false);
 assert.equal(canManageDevices({role:'owner'}),true);
 assert.equal(canAccessWarehouseScope({role:'supervisor',zone:'Olot'},{lot,zone:'Figueres'}),false);
 assert.equal(canAccessWarehouseScope({role:'logistics'},{lot:'Lot 7',zone:'Other'}),true);
 assert.ok(WAREHOUSE_DEPLOYMENTS.length>=4);
});
test('Blanes units unique, same K checklist family and original plates',()=>{
 for(const [unit,plate] of [['K1351','4698NLJ'],['K1358','3294NLL'],['K1359','3290NLL']]){
  const rows=TSNU_FLEET_ADDITIONS.filter(r=>r.unit===unit);
  assert.equal(rows.length,1);assert.equal(rows[0].zone,'Blanes');assert.equal(rows[0].plate,plate);
  assert.equal(tsnuAddedUnits('Blanes')[unit],'TSNU');assert.equal(tsnuAddedUnits('Girona')[unit],undefined);
 }
});
