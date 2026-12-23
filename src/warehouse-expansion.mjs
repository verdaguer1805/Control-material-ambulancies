import { SUPERVISIONS } from './data.js';
import { DEFAULT_STOCK_LOT } from './warehouse-defaults.mjs';
import { isNonStockUnit } from './unit-checklist-config.mjs';

const slug = (value) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');

// Provisioning template; warehouse-config.mjs explicitly enables validated deployments.
export const STAGED_WAREHOUSE_DEPLOYMENTS = ['Figueres', 'Girona', 'Blanes'].map((zone) => {
  const units = Object.entries(SUPERVISIONS[zone]);
  const stockUnits = units.filter(([unit]) => unit.startsWith('SUPERVISOR_') || !isNonStockUnit(unit));
  const towns = [...new Set(stockUnits.filter(([unit]) => !unit.startsWith('SUPERVISOR_')).map(([, town]) => town))];
  const warehouses = [zone, ...towns.filter((town) => town !== zone).sort((a, b) => a.localeCompare(b, 'ca'))].map((name) => ({
    id: `lot5_${slug(zone)}_${name === zone ? 'central' : slug(name)}`,
    name, kind: name === zone ? 'central' : 'subwarehouse',
    unitCount: stockUnits.filter(([unit, town]) => !unit.startsWith('SUPERVISOR_') && town === name).length,
  }));
  const deployment = {
    lot: DEFAULT_STOCK_LOT, zone, enabled: false, initializeRpc: null,
    safetyRpc: 'set_expansion_safety_percentages',
    openingQuantity: 1000, safetyPercentage: 30, warehouses,
    unitAssignments: Object.fromEntries(stockUnits.map(([unit, town]) => [
      unit.startsWith('SUPERVISOR_') ? `Material Supervisor · ${zone}` : unit,
      warehouses.find((w) => w.name === (unit.startsWith('SUPERVISOR_') ? zone : town)).id,
    ])),
  };

  // La Bisbal and Torroella were moved from Figueres to Girona in Supabase
  // without changing their warehouse IDs, so keep those IDs as the canonical
  // database keys.  Re-generating them from the new zone would make the stock
  // screen query empty warehouses and display zero quantities/minimums.
  if (zone === 'Girona') {
    const legacyIds = new Map([
      ["La Bisbal d'Empordà", 'lot5_figueres_la_bisbal_d_emporda'],
      ['Torroella de Montgrí/Estartit', 'lot5_figueres_torroella_de_montgri_estartit'],
    ]);
    deployment.warehouses = deployment.warehouses.map((warehouse) => ({
      ...warehouse,
      id: legacyIds.get(warehouse.name) || warehouse.id,
    }));
    const warehouseIdByName = new Map(deployment.warehouses.map((warehouse) => [warehouse.name, warehouse.id]));
    deployment.unitAssignments = Object.fromEntries(stockUnits.map(([unit, town]) => {
      const warehouseName = unit.startsWith('SUPERVISOR_') ? zone : town;
      const assignmentKey = unit.startsWith('SUPERVISOR_') ? `Material Supervisor · ${zone}` : unit;
      return [assignmentKey, warehouseIdByName.get(warehouseName)];
    }));
  }

  // Pineda de Mar is one population with two physical stock points. Keep the
  // population unchanged for reports, but expose the two warehouses separately
  // so G443/G445 and G444 can consume from their real location.
  if (zone === 'Blanes') {
    const pineda = deployment.warehouses.find((w) => w.id === 'lot5_blanes_pineda_de_mar');
    if (!pineda) throw new Error('Missing Pineda de Mar warehouse');
    // Keep the original ID so existing inventory, movements and history remain
    // attached to the first physical point.
    const pineda1 = { ...pineda, name: 'Pineda G443/G445', unitCount: 2 };
    const pineda2 = { ...pineda, id: 'lot5_blanes_pineda_de_mar_2', name: 'Pineda G444', unitCount: 1 };
    deployment.warehouses = deployment.warehouses.flatMap((w) =>
      w.id === pineda.id ? [pineda1, pineda2] : [w]);
    deployment.unitAssignments = {
      ...deployment.unitAssignments,
      G443: pineda1.id,
      G445: pineda1.id,
      G444: pineda2.id,
    };
  }
  return deployment;
});

export function planOpeningInventory(config, baseMinimums, materials, existing = []) {
  const seen = new Set(existing.map((row) => JSON.stringify([row.warehouse_id, row.material])));
  return config.warehouses.flatMap((warehouse) => materials.flatMap((material) => {
    if (seen.has(JSON.stringify([warehouse.id, material]))) return [];
    const minimum = baseMinimums[material];
    if (!Number.isSafeInteger(minimum) || minimum < 0) throw new Error(`Missing or invalid Camprodon minimum: ${material}`);
    const weight = warehouse.kind === 'central' ? config.warehouses.reduce((sum, w) => sum + w.unitCount, 0) : warehouse.unitCount;
    const base = minimum * weight;
    return [{ warehouse_id: warehouse.id, material, quantity: config.openingQuantity,
      minimum_base_quantity: base, safety_percentage: config.safetyPercentage,
      minimum_quantity: warehouse.kind === 'central' ? Math.ceil(base * (100 + config.safetyPercentage) / 100) : base }];
  }));
}
