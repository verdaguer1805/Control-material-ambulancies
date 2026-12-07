// Report-only classification supplied by operations. No assignment/template changes.
export function reportUnitReinforcement(lot, zone, unit) {
  if (lot !== 'Lot 5 · Girona - Alt Maresme' || zone !== 'Figueres') return '';
  const indicative = String(unit || '').trim().toUpperCase();
  return ['G469', 'G437'].includes(indicative) ? 'PIUC' : '';
}
