// All registered units are report-visible. Historical temporary exclusions for
// G2/G3 vehicles were removed once the VIR checklist became available.
const hiddenByScope = {};
export function reportUnitVisible(lot,zone,unit) {
  return !hiddenByScope[lot]?.[zone]?.has(String(unit || '').trim().toUpperCase());
}
export function filterReportUnits(data,lot,zone) {
  const visible=rows=>rows==null?rows:rows.filter(row=>reportUnitVisible(lot,zone,row.unit));
  const tsnu=data.tsnu || {};
  return {...data,records:visible(data.records),submissions:visible(data.submissions),svbChecklists:visible(data.svbChecklists),svbRoster:visible(data.svbRoster),bpChecklists:visible(data.bpChecklists),
    ...(Object.hasOwn(data,'slChecklists')?{slChecklists:visible(data.slChecklists)}:{}),
    ...(Object.hasOwn(data,'virChecklists')?{virChecklists:visible(data.virChecklists)}:{}),
    tsnu:{...tsnu,shifts:visible(tsnu.shifts),withdrawals:visible(tsnu.withdrawals),roster:visible(tsnu.roster)}};
}
