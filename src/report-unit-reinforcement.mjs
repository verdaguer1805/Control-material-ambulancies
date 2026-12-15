// Report-only classification supplied by operations. No assignment/template changes.
// PIUC is a Lot 5 report label; it does not alter the unit's zone, warehouse or history.
const LOT5_PIUC_UNITS = new Set([
  'G437', 'G438', 'G439', 'G445', 'G446', 'G469', 'G477', 'G478'
]);

export function reportUnitReinforcement(lot, zone, unit) {
  if (lot !== 'Lot 5 · Girona - Alt Maresme') return '';
  const indicative = String(unit || '').trim().toUpperCase();
  return LOT5_PIUC_UNITS.has(indicative) ? 'PIUC' : '';
}
