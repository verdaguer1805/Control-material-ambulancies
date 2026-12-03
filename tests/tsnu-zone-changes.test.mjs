import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {TSNU_UNITS,validateUnitChecklist,managedDeviceZone} from '../src/unit-checklist-config.mjs';
import {TSNU_FLEET_ADDITIONS} from '../src/tsnu-fleet-additions.mjs';
import {auditItems,validTsnuAuditVehicle} from '../src/vehicle-audit.mjs';
const lot='Lot 5 · Girona - Alt Maresme';
const expected={K1375:'Figueres',KE1399:'Figueres',KE1400:'Figueres',KE1401:'Girona',KE1402:'Girona'};
test('December TSNU corrections appear once in the correct lot and zone',()=>{
 for(const [unit,zone] of Object.entries(expected)){
  assert.deepEqual(Object.entries(TSNU_UNITS[lot]).filter(([,units])=>Object.hasOwn(units,unit)).map(([z])=>z),[zone]);
  assert.equal(managedDeviceZone({lot,unit},{[lot]:{Olot:{},Figueres:{},Girona:{},Blanes:{}}}),zone);
  assert.equal(validateUnitChecklist({lot,unit,zone,service:'TSNU',warehouse:'Chosen',warehouseId:'chosen'},TSNU_UNITS[lot][zone]).checklist,'TSNU');
  assert.ok(validTsnuAuditVehicle(unit));
  assert.ok(auditItems('TSNU',unit).length>0);
  assert.equal(TSNU_UNITS['Lot 7']?.[zone]?.[unit],undefined);
 }
 assert.equal(TSNU_FLEET_ADDITIONS.find(r=>r.unit==='K1375'),undefined,'do not invent a plate');
});
test('zone migration agrees with client and never modifies historical or operational records',()=>{
 const sql=readFileSync(new URL('../sql/tsnu-lot5-zones-2026-12-03.sql',import.meta.url),'utf8');
 for(const [,unit,,zone,plate] of sql.matchAll(/\('(KE\d+)','(\w+)','(\w+)','(\d{4}[A-Z]{3})'\)/g)){
  assert.equal(expected[unit],zone);
  assert.equal(TSNU_FLEET_ADDITIONS.find(r=>r.unit===unit)?.zone,zone);
  assert.equal(TSNU_FLEET_ADDITIONS.find(r=>r.unit===unit)?.plate,plate);
 }
 assert.doesNotMatch(sql,/\b(update|delete from|insert into)\s+public\.(tsnu_unit_assignments|tsnu_shift_sessions|tsnu_withdrawals|warehouse_inventory|device_authorizations|stock_movements)\b/i);
});
