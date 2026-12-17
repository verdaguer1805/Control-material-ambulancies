import {tsnuAddedUnits} from './tsnu-fleet-additions.mjs';
export const UNIT_CHECKLIST_KEY = 'cma_unit_checklist_v1';
export const TSU_CHECKLISTS = ['SVB', 'SVB 4x4', 'VIR', 'Polivalente', 'Logística'];
export const isVirUnit = unit => /^G3[0-9]+$/i.test(String(unit || '').trim());
// Operational units supplied externally: keep them available for checklists
// and reports, but never assign them to Falck stock or consumption. All G2/G3
// units are externally supplied; the set remains for explicit future rules.
export const NON_STOCK_UNITS = new Set(['G216']);
export const isNonStockUnit = unit => {
  const normalized = String(unit || '').trim().toUpperCase();
  return NON_STOCK_UNITS.has(normalized) || /^G[23]/.test(normalized);
};
export const unitUsesWarehouse = unit => !isNonStockUnit(unit);
// Checklist-only units: deliberately separate from stock/report warehouse mappings.
export const TSNU_UNITS = {
  'Lot 5 · Girona - Alt Maresme': {
    Olot: Object.fromEntries([
      'K1374', 'K1376', 'K1377', 'T1647', 'T1648', 'T1649', 'T1650', 'T1651', 'T1652', 'T1731', 'T1732', 'T1733', 'T1734',
      'T1735', 'T1736', 'T1738', 'T1740',
      'T1744', 'KE1388',
    ].map(unit => [unit, 'TSNU'])),
    Figueres: {...tsnuAddedUnits('Figueres'), K1375:'TSNU', B1103:'TSNU'},
    Girona: tsnuAddedUnits('Girona'),
    Blanes: tsnuAddedUnits('Blanes'),
  },
};
// Historical classification only: retired units must not appear in selectors.
const RETIRED_TSNU_UNITS = {'Lot 5 · Girona - Alt Maresme':{Olot:['T1737','T1739','T1741','T1742','T1743']}};
const CAMPDEVANOL_TSNU = new Set(['K1376','K1377','T1731','T1732','T1733','T1734','T1735','T1736']);
export function tsnuWarehouse(unit, lot, zone) {
  if (!Object.hasOwn(TSNU_UNITS[lot]?.[zone] || {}, unit)) return '';
  if (lot === 'Lot 5 · Girona - Alt Maresme' && zone === 'Figueres' && unit === 'B1103') return 'Figueres';
  if (lot === 'Lot 5 · Girona - Alt Maresme' && zone === 'Olot')
    return CAMPDEVANOL_TSNU.has(unit) ? 'Campdevànol' : 'Olot';
  return '';
}
export function readUnitChecklist(storage, unit, lot) {
  try {
    const value = JSON.parse(storage.getItem(UNIT_CHECKLIST_KEY) || 'null');
    if (value?.unit === unit && value?.lot === lot && ['TSU','TSNU'].includes(value.service)) {
      if (value.service==='TSU' && isVirUnit(unit)) return {...value,checklist:'VIR'};
      return /^BP[0-9]+$/i.test(unit)&&value.service==='TSU'?{...value,checklist:'Polivalente'}:value;
    }
  } catch { /* Older assignments keep TSU and their existing settings. */ }
  // Existing operational mobiles need no reassignment or storage reset.
  // An explicit later admin assignment above always takes precedence.
  if (lot === 'Lot 5 · Girona - Alt Maresme' && ['G452','G413','G453'].includes(unit)) {
    return {unit, lot, zone:'Olot', service:'TSU', checklist:'SVB'};
  }
  return {unit, lot, service:'TSU', checklist:isVirUnit(unit)?'VIR':/^BP[0-9]+$/i.test(unit)?'Polivalente':''};
}
export function deviceServiceLabel(unit, lot) {
  return Object.values(TSNU_UNITS[lot] || {}).some(units => Object.hasOwn(units, unit)) || Object.values(RETIRED_TSNU_UNITS[lot]||{}).some(units=>units.includes(unit)) ? 'TSNU · Solo checklist' : 'TSU / Material';
}
export function managedDeviceZone(device, lots) {
  const zones = lots[device.lot] || {};
  const supervisor = /^Material supervisor\s*·\s*(.+)$/i.exec(device.unit || '');
  if (supervisor && Object.hasOwn(zones, supervisor[1])) return supervisor[1];
  return Object.keys(zones).find(zone => Object.hasOwn(zones[zone], device.unit) || Object.hasOwn(TSNU_UNITS[device.lot]?.[zone] || {}, device.unit) || RETIRED_TSNU_UNITS[device.lot]?.[zone]?.includes(device.unit)) || '';
}
export function filterManagedDevices(devices, service = 'all', includeRevoked = false, scope = {}, lots = {}) {
  return devices.filter(device => {
    if (scope.lot && device.lot !== scope.lot) return false;
    if (scope.zone && managedDeviceZone(device, lots) !== scope.zone) return false;
    if (!includeRevoked && !device.active) return false;
    const tsnu = deviceServiceLabel(device.unit, device.lot).startsWith('TSNU');
    return service === 'all' || (service === 'TSNU' ? tsnu : !tsnu);
  }).sort((a, b) =>
    String(a.lot || '').localeCompare(String(b.lot || ''), 'es', {numeric:true}) ||
    managedDeviceZone(a, lots).localeCompare(managedDeviceZone(b, lots), 'es') ||
    String(a.unit || '').localeCompare(String(b.unit || ''), 'es', {numeric:true}) ||
    Number(b.active) - Number(a.active)
  );
}
export function validateUnitChecklist({service, checklist, unit, lot, zone, shift, warehouse = '', warehouseId = '', supervisor = false}, units) {
  if (!lot || !zone || !unit || !Object.hasOwn(units || {}, unit)) throw new Error('Selecciona una unidad de esta zona');
  if (!['TSU','TSNU'].includes(service)) throw new Error('Selecciona TSU o TSNU');
  if (service === 'TSNU' && !Object.hasOwn(TSNU_UNITS[lot]?.[zone] || {}, unit)) throw new Error('Todavía no hay unidades TSNU configuradas');
  if (supervisor) return {service:'TSU', checklist:'', unit, lot, zone, shift:''};
  if (service === 'TSU' && !TSU_CHECKLISTS.includes(checklist)) throw new Error('Selecciona el tipo de checklist');
  if (service === 'TSU' && isVirUnit(unit) && checklist !== 'VIR') throw new Error('Las unidades G3 deben usar el checklist VIR');
  if (service === 'TSU' && checklist === 'VIR' && !isVirUnit(unit)) throw new Error('El checklist VIR solo está disponible para unidades G3');
  if (service === 'TSU' && !['07:00','08:00','09:00'].includes(shift)) throw new Error('Selecciona la hora de inicio de guardia');
  if (service === 'TSNU' && (!warehouse || !warehouseId)) throw new Error('Selecciona el almacén asignado');
  return {service, checklist:service === 'TSNU' ? 'TSNU' : checklist, unit, lot, zone, shift:service === 'TSNU' ? '' : shift, ...(service === 'TSNU' ? {warehouse,warehouseId} : {})};
}
