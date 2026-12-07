import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {TSNU_UNITS,validateUnitChecklist,managedDeviceZone,readUnitChecklist} from '../src/unit-checklist-config.mjs';
import {TSNU_FLEET_ADDITIONS} from '../src/tsnu-fleet-additions.mjs';
import {auditItems,validTsnuAuditVehicle} from '../src/vehicle-audit.mjs';
const lot='Lot 5 · Girona - Alt Maresme';
const rows=[["K1360","Blanes","3355NLL"],["K1361","Blanes","3278NLL"],["K1362","Blanes","9116NLL"],["K1363","Blanes","9117NLL"],["K1364","Blanes","9121NLL"],["K1365","Blanes","9111NLL"],["K1366","Blanes","9118NLL"],["KE1395","Blanes","1585NLP"],["KE1397","Blanes","1582NLP"],["KE1398","Blanes","1724NLP"],["T1701","Blanes","4290NLH"],["T1702","Blanes","4291NLH"],["T1703","Blanes","4292NLH"],["T1704","Blanes","4298NLH"],["T1705","Blanes","4296NLH"],["T1706","Blanes","9733NLH"],["T1707","Blanes","9683NLH"],["T1708","Blanes","9732NLH"],["T1710","Blanes","9741NLH"],["T1713","Blanes","9686NLH"],["T1714","Blanes","9689NLH"],["T1715","Blanes","9688NLH"]];
test('twenty-two transferred TSNU units appear only in Girona for new assignment and device management',()=>{
 for(const [unit,old,plate] of rows){
  assert.deepEqual(Object.entries(TSNU_UNITS[lot]).filter(([,units])=>Object.hasOwn(units,unit)).map(([zone])=>zone),['Girona']);
  assert.equal(managedDeviceZone({lot,unit},{[lot]:{Olot:{},Figueres:{},Girona:{},Blanes:{}}}),'Girona');
  assert.equal(validateUnitChecklist({lot,unit,zone:'Girona',service:'TSNU',warehouse:'Chosen',warehouseId:'chosen'},TSNU_UNITS[lot].Girona).checklist,'TSNU');
  assert.throws(()=>validateUnitChecklist({lot,unit,zone:old,service:'TSNU',warehouse:'Chosen',warehouseId:'chosen'},TSNU_UNITS[lot][old]));
  assert.deepEqual(TSNU_FLEET_ADDITIONS.filter(r=>r.unit===unit).map(r=>[r.zone,r.plate]),[['Girona',plate]]);
  assert.ok(validTsnuAuditVehicle(unit));
  assert.ok(auditItems('TSNU',unit).length>0);
  for(const otherLot of ['Lot 7','Lot 10'])assert.equal(TSNU_UNITS[otherLot]?.Girona?.[unit],undefined);
 }
});
test('saved TSNU contexts are not silently reassigned or deleted by the new roster',()=>{
 for(const [unit,zone] of rows){
  const saved={lot,unit,zone,service:'TSNU',checklist:'TSNU',warehouseId:'original',warehouse:'Original'};
  let writes=0; const storage={getItem:()=>JSON.stringify(saved),setItem:()=>writes++,removeItem:()=>writes++};
  assert.deepEqual(readUnitChecklist(storage,unit,lot),saved);
  assert.equal(writes,0);
 }
});
test('twenty-two-unit SQL is additive and does not rewrite historical or operational records',()=>{
 const sql=readFileSync(new URL('../sql/tsnu-girona-twenty-two-2026-12-07.sql',import.meta.url),'utf8');
 for(const [unit,old,plate] of rows)assert.ok(sql.includes(`('${unit}','${old}','${plate}')`));
 assert.doesNotMatch(sql,/\bdelete\s+from\b/i);
 assert.doesNotMatch(sql,/\b(update|insert into)\s+public\.(tsnu_unit_assignments|tsnu_shift_sessions|device_authorizations|warehouse_inventory|stock_movements|tsnu_withdrawals)\b/i);
 assert.match(sql,/MOBIL_ACTIU_NO_SHA_TOCAT_RES/);
 assert.match(sql,/GUARDIA_OBERTA_NO_SHA_TOCAT_RES/);
});
