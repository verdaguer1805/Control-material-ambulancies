import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {TSNU_UNITS,validateUnitChecklist,managedDeviceZone,readUnitChecklist} from '../src/unit-checklist-config.mjs';
import {TSNU_FLEET_ADDITIONS} from '../src/tsnu-fleet-additions.mjs';
import {auditItems,validTsnuAuditVehicle} from '../src/vehicle-audit.mjs';
const lot='Lot 5 · Girona - Alt Maresme';
const rows=[['KE1389','Blanes','1217NLP'],['KE1392','Blanes','1577NLP'],['KE1393','Blanes','1583NLP'],['KE1394','Blanes','1261NLP'],['KE1396','Blanes','1212NLP'],['T1709','Blanes','9684NLH'],['T1711','Blanes','9685NLH'],['T1712','Blanes','9687NLH'],['T1730','Figueres','9735NLH']];
test('nine transferred TSNU units appear only in Girona for new assignment and device management',()=>{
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
test('nine-unit SQL is additive and does not rewrite historical or operational records',()=>{
 const sql=readFileSync(new URL('../sql/tsnu-girona-nine-2026-12-07.sql',import.meta.url),'utf8');
 for(const [unit,old,plate] of rows)assert.ok(sql.includes(`('${unit}','${old}','${plate}')`));
 assert.doesNotMatch(sql,/\bdelete\s+from\b/i);
 assert.doesNotMatch(sql,/\b(update|insert into)\s+public\.(tsnu_unit_assignments|tsnu_shift_sessions|device_authorizations|warehouse_inventory|stock_movements|tsnu_withdrawals)\b/i);
 assert.match(sql,/MOBIL_ACTIU_NO_SHA_TOCAT_RES/);
 assert.match(sql,/GUARDIA_OBERTA_NO_SHA_TOCAT_RES/);
});
