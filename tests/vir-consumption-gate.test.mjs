import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {isVirUnit,unitUsesWarehouse} from '../src/unit-checklist-config.mjs';

const source=readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8');
const sql=readFileSync(new URL('../sql/vir-consumption-gate-v1.sql',import.meta.url),'utf8');

test('G305 and G306 are VIR units without Falck stock consumption',()=>{
  for (const unit of ['G305','G306']) {
    assert.equal(isVirUnit(unit),true);
    assert.equal(unitUsesWarehouse(unit),false);
  }
});

test('VIR authorization skips consumption guard recovery and preserves the handoff contract',()=>{
  const body=source.split('  async function prepareDeviceGuard')[1].split('  const editDeadline')[0];
  assert.match(body,/targetConfig=readUnitChecklist\(localStorage,targetUnit,targetLot\)/);
  assert.match(body,/targetConfig\.service==='TSNU'/);
  assert.match(body,/targetConfig\.checklist==='VIR'/);
  assert.match(body,/!unitUsesWarehouse\(targetUnit\)/);
  assert.match(body,/localStorage\.removeItem\(GUARD_HANDOFF_KEY\)/);
});

test('VIR workers see checklist/inoperability wording, not consumption wording',()=>{
  assert.match(source,/Checklist VIR · Inoperatividades/);
  assert.match(source,/Solo se enviarán checklist e inoperatividades/);
  assert.match(source,/currentChecklistConfig\.checklist === 'VIR'/);
});

test('the deployed consumption gate blocks G2/G3 and preserves existing data',()=>{
  assert.match(sql,/upper\(trim\(coalesce\(p_unit,''\)\)\)\s*~\s*'\^G\[23\]'/);
  assert.match(sql,/UNIT_EXTERNAL_STOCK/);
  assert.match(sql,/public\.non_stock_units/);
  assert.doesNotMatch(sql,/delete\s+from\s+public\.(?:device_authorizations|incidents|warehouse_inventory|vir_checklist_submissions)/i);
  assert.match(sql,/create or replace function public\.require_single_consumption_device/);
});

test('VIR refrigerator point keeps a phone-sized hit target and visible grey marker',()=>{
  const virMap=readFileSync(new URL('../src/VirChecklistMap.jsx',import.meta.url),'utf8');
  assert.match(virMap,/asistencial:[^\n]*positions:\{1:\[29,38\]\}/);
  const css=readFileSync(new URL('../src/vehicle-audit-map.css',import.meta.url),'utf8');
  assert.match(css,/\.vir-audit-view \.audit-marker\.vir-marker\{[^}]*width:52px[^}]*height:52px/);
  assert.doesNotMatch(css,/vir-marker\.pending\{background:transparent/);
});
