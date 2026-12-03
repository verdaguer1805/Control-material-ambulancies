// Report-only lookup. Never borrow a population from another lot or zone,
// nor confuse the withdrawal warehouse with the unit's configured base.
export function reportUnitPopulation(lots, lot, zone, unit) {
  const units = lots?.[lot]?.[zone];
  const key = String(unit || '').trim().toUpperCase();
  if (!units || !Object.hasOwn(units, key)) return '';
  const population = units[key];
  return typeof population === 'string' ? population : '';
}
