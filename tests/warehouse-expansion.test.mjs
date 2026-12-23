import test from 'node:test';
import assert from 'node:assert/strict';
import { STAGED_WAREHOUSE_DEPLOYMENTS as configs, planOpeningInventory } from '../src/warehouse-expansion.mjs';
import { DEFAULT_STOCK_LOT, getWarehouseScope } from '../src/warehouse-config.mjs';

test('validated zones count only stock-supplied ambulances and keep three supervisor assignments', () => {
  assert.deepEqual(configs.map(c => c.warehouses.reduce((n, w) => n + w.unitCount, 0)), [11, 20, 18]);
  assert.deepEqual(configs.map(c => c.warehouses.length - 1), [7, 11, 10]);
  const assignments = configs.flatMap(c => Object.keys(c.unitAssignments));
  assert.equal(assignments.length, 52);
  assert.equal(new Set(assignments).size, 52);
  for (const c of configs) {
    assert.equal(c.unitAssignments[`Material Supervisor · ${c.zone}`], c.warehouses[0].id);
    assert.equal(getWarehouseScope(DEFAULT_STOCK_LOT, c.zone).central.id, c.warehouses[0].id);
    assert.equal(c.enabled, false);
    assert.equal(c.initializeRpc, null);
    assert(!c.warehouses.some(w => w.id.includes('olot')));
  }
});

test('Pineda de Mar keeps one population with two physical warehouses', () => {
  const blanes = configs.find((c) => c.zone === 'Blanes');
  assert.equal(blanes.warehouses.find((w) => w.id === 'lot5_blanes_pineda_de_mar').unitCount, 2);
  assert.equal(blanes.warehouses.find((w) => w.id === 'lot5_blanes_pineda_de_mar_2').unitCount, 1);
  assert.equal(blanes.unitAssignments.G443, 'lot5_blanes_pineda_de_mar');
  assert.equal(blanes.unitAssignments.G445, 'lot5_blanes_pineda_de_mar');
  assert.equal(blanes.unitAssignments.G444, 'lot5_blanes_pineda_de_mar_2');
  assert.equal(new Set(blanes.warehouses.map((w) => w.name)).size, blanes.warehouses.length);
});

test('Girona keeps the existing database IDs for moved La Bisbal and Torroella stock', () => {
  const girona = configs.find((c) => c.zone === 'Girona');
  assert.equal(girona.warehouses.find((w) => w.name === "La Bisbal d'Empordà").id, 'lot5_figueres_la_bisbal_d_emporda');
  assert.equal(girona.warehouses.find((w) => w.name === 'Torroella de Montgrí/Estartit').id, 'lot5_figueres_torroella_de_montgri_estartit');
  assert.equal(girona.unitAssignments.G433, 'lot5_figueres_la_bisbal_d_emporda');
  assert.equal(girona.unitAssignments.G434, 'lot5_figueres_torroella_de_montgri_estartit');
  assert.equal(girona.unitAssignments.G437, 'lot5_figueres_torroella_de_montgri_estartit');
});

test('minimums count each ambulance once and round central safety upward', () => {
  for (const c of configs) {
    const rows = planOpeningInventory(c, { Test: 3 }, ['Test']);
    assert(rows.every(r => r.quantity === 1000));
    assert.equal(rows[0].minimum_quantity, Math.ceil(3 * c.warehouses.reduce((n,w) => n+w.unitCount,0) * 1.3));
    for (let i=1; i<rows.length; i++) assert.equal(rows[i].minimum_quantity, 3*c.warehouses[i].unitCount);
    rows[0].quantity = 17;
    rows[1].minimum_quantity = 99;
    assert.deepEqual(planOpeningInventory(c, { Test: 3 }, ['Test'], rows), []);
    assert.equal(rows[0].quantity, 17);
    assert.equal(rows[1].minimum_quantity, 99);
  }
});

test('missing base minimum fails instead of silently configuring zero', () => {
  assert.throws(() => planOpeningInventory(configs[0], {}, ['Unknown']), /Camprodon/);
});
