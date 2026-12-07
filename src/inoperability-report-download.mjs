import {madridDayStart,inoperabilityReportRows} from './unit-operability-report.mjs';

export function reportScopeValid(scope){
 return scope?.role==='owner'||
  (scope?.role==='reports_viewer'&&typeof scope.lot==='string'&&!!scope.lot.trim())||
  (scope?.role==='supervisor'&&typeof scope.lot==='string'&&!!scope.lot.trim()&&typeof scope.zone==='string'&&!!scope.zone.trim());
}
export async function collectInoperabilityReport({rpc,scope,lot,zone,from,to}){
 if(!reportScopeValid(scope)||!lot||(scope.lot&&scope.lot!==lot)||
   (scope.role==='supervisor'&&scope.zone!==zone))throw new Error('No tienes permiso para este lote o zona.');
 if(from>to)throw new Error('Selecciona un período válido.');
 const args={p_lot:lot,p_zone:zone||null,p_from:madridDayStart(from),p_to:madridDayStart(to,1)};
 const records=new Map();
 for(let offset=0;;offset+=1000){
  const data=await rpc('get_unit_inoperability_report',{...args,p_offset:offset});
  if(!Array.isArray(data)||data.length>1000||data.some(row=>!row?.id||row.lot!==lot||(zone&&row.zone!==zone)))
   throw new Error('No se ha podido validar el ámbito del informe. No se ha descargado ningún archivo.');
  const before=records.size;
  for(const row of data)records.set(row.id,row);
  if(data.length<1000)break;
  if(records.size===before)throw new Error('La consulta no ha avanzado. Vuelve a descargar el informe.');
 }
 return [...records.values()].sort((a,b)=>String(b.started_at).localeCompare(String(a.started_at))||String(a.unit).localeCompare(String(b.unit))||String(a.id).localeCompare(String(b.id)));
}
export function inoperabilityWorkbook(XLSX,records){
 const rows=inoperabilityReportRows(records);
 const sheet=XLSX.utils.json_to_sheet(rows),book=XLSX.utils.book_new();
 sheet['!cols']=[12,16,23,23,38,25,26,20,20,48,48,38,12,24,48,23,23].map(wch=>({wch}));
 sheet['!autofilter']={ref:sheet['!ref']};
 for(const [key,cell] of Object.entries(sheet))if(!key.startsWith('!'))cell.s={alignment:{vertical:'top',wrapText:true},...(key.match(/\d+$/)?.[0]==='1'?{font:{bold:true,color:{rgb:'FFFFFF'}},fill:{fgColor:{rgb:'006477'}}}:{})};
 XLSX.utils.book_append_sheet(book,sheet,'Inoperatividades');
 return book;
}
