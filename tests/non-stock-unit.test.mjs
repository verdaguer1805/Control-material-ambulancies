import test from 'node:test';
import assert from 'node:assert/strict';
import {NON_STOCK_UNITS,isNonStockUnit,unitUsesWarehouse} from '../src/unit-checklist-config.mjs';
import {getWarehouseScope} from '../src/warehouse-config.mjs';
import {STAGED_WAREHOUSE_DEPLOYMENTS,planOpeningInventory} from '../src/warehouse-expansion.mjs';

test('G216 stays operational but Castelló stock counts only G466',()=>{
  assert.equal(NON_STOCK_UNITS.has('G216'),true);
  for (const unit of ['G202','G206','G216','G300','G303','G306','G307']) {
    assert.equal(isNonStockUnit(unit),true);
    assert.equal(unitUsesWarehouse(unit),false);
  }
  assert.equal(unitUsesWarehouse('G216'),false);
  assert.equal(unitUsesWarehouse('G466'),true);
  const scope=getWarehouseScope('Lot 5 · Girona - Alt Maresme','Figueres');
  for (const unit of ['G202','G206','G216','G300','G303','G306','G307']) assert.equal(scope.unitAssignments[unit],undefined);
  assert.equal(scope.unitAssignments.G466,scope.warehouses.find(w=>w.name==="Castelló d'Empúries").id);
  assert.equal(scope.warehouses.find(w=>w.name==="Castelló d'Empúries").unitCount,1);
  const figueres=STAGED_WAREHOUSE_DEPLOYMENTS.find(c=>c.zone==='Figueres');
  const rows=planOpeningInventory(figueres,{Test:3},['Test']);
  const castello=rows.find(row=>row.warehouse_id==='lot5_figueres_castello_d_empuries');
  assert.equal(castello.minimum_base_quantity,3);
  assert.equal(castello.minimum_quantity,3);
});
