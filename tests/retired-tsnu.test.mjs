import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {TSNU_UNITS,deviceServiceLabel,managedDeviceZone,validateUnitChecklist,tsnuWarehouse,readUnitChecklist,UNIT_CHECKLIST_KEY} from '../src/unit-checklist-config.mjs';
import {tsnuChecklistType,tsnuChecklistItems} from '../src/tsnu-checklist-catalog.mjs';
const lot='Lot 5 · Girona - Alt Maresme';

test('December additions use Tango and central Olot without crossing lot or zone',()=>{
 for(const unit of ['T1647','T1648','T1649']) {
  assert.equal(TSNU_UNITS[lot].Olot[unit],'TSNU');
  assert.equal(tsnuWarehouse(unit,lot,'Olot'),'Olot');
  assert.equal(tsnuWarehouse(unit,lot,'Figueres'),'');
  assert.equal(tsnuWarehouse(unit,'Lot 10','Olot'),'');
  assert.equal(tsnuChecklistType(unit),'T');
  assert.deepEqual(tsnuChecklistItems(unit),tsnuChecklistItems('T1651'));
  const setup={unit,lot,zone:'Olot',service:'TSNU',warehouse:'Olot',warehouseId:'lot5_olot_central'};
  assert.equal(validateUnitChecklist(setup,TSNU_UNITS[lot].Olot).warehouseId,'lot5_olot_central');
 }
});

test('roster release reads existing assignments without erasing pending local data',()=>{
 for(const unit of ['T1737','T1739','T1742','T1743','G450']) {
  const saved={unit,lot,zone:'Olot',service:unit.startsWith('T')?'TSNU':'TSU',checklist:unit.startsWith('T')?'TSNU':'SVB'};
  const values=new Map([[UNIT_CHECKLIST_KEY,JSON.stringify(saved)],['pending-checklist','{"answers":{"one":"ok"}}']]);
  const before=[...values];
  const storage={getItem:key=>values.get(key),setItem(){assert.fail('no storage writes');},removeItem(){assert.fail('no storage deletion');},clear(){assert.fail('no storage clearing');}};
  assert.deepEqual(readUnitChecklist(storage,unit,lot),saved);
  assert.deepEqual([...values],before);
 }
});

test('December retirements leave every Lot 5 selector but retain historical classification',()=>{
 for(const unit of ['T1737','T1739','T1742']) {
  for(const [zone,units] of Object.entries(TSNU_UNITS[lot])) {
   assert.equal(Object.hasOwn(units,unit),false);
   assert.throws(()=>validateUnitChecklist({service:'TSNU',lot,zone,unit},units));
  }
  assert.equal(deviceServiceLabel(unit,lot),'TSNU · Solo checklist');
  assert.equal(managedDeviceZone({lot,unit},{[lot]:{Olot:{},Girona:{}}}),'Olot');
  assert.equal(managedDeviceZone({lot:'Other lot',unit},{[lot]:{Olot:{}}}),'');
 }
 const sql=fs.readFileSync(new URL('../sql/retire-tsnu-lot5-2026-12-04.sql',import.meta.url),'utf8');
 assert.doesNotMatch(sql,/\bdelete\b|\btruncate\b|\bdrop\b/i);
 assert.doesNotMatch(sql,/update public\.(tsnu_withdrawals|stock_movements|tsnu_unit_assignments)/i);
 assert.doesNotMatch(sql,/set\s+(checklist_answers|checklist_submitted_at|started_at)\s*=/i);
 assert.match(sql,/OWNER_APPROVED_UNIT_RETIREMENT_2026_12_04/);
});
test('retired T1741 cannot be assigned but keeps historical service and zone',()=>{
 assert.equal(TSNU_UNITS[lot].Olot.T1741,undefined);
 assert.equal(deviceServiceLabel('T1741',lot),'TSNU · Solo checklist');
 assert.equal(managedDeviceZone({lot,unit:'T1741'},{[lot]:{Olot:{}}}),'Olot');
 assert.equal(managedDeviceZone({lot:'Other lot',unit:'T1741'},{[lot]:{Olot:{}}}),'');
 assert.throws(()=>validateUnitChecklist({service:'TSNU',lot,zone:'Olot',unit:'T1741'},TSNU_UNITS[lot].Olot));
});
test('retirement preserves history and report reads submitted shifts independently of active roster',()=>{
 const sql=fs.readFileSync(new URL('../sql/retire-t1741-olot.sql',import.meta.url),'utf8');
 assert.doesNotMatch(sql,/\bdelete\b|\btruncate\b|\bdrop\b/i);
 assert.doesNotMatch(sql,/update public\.tsnu_shift_sessions/i);
 const reports=fs.readFileSync(new URL('../sql/admin-tsnu-reports-v1.sql',import.meta.url),'utf8');
 assert.match(reports,/from public\.tsnu_shift_sessions s/);assert.doesNotMatch(reports,/t\.active/);
});
