import test from 'node:test';
import assert from 'node:assert/strict';
import XLSX from 'xlsx-js-style';
import {collectInoperabilityReport,inoperabilityWorkbook,reportScopeValid} from '../src/inoperability-report-download.mjs';
const lot='Lot 5',from='2026-12-07',to=from;
const row=(id,zone='Olot',l=lot)=>({id,lot:l,zone,unit:'G'+id,vehicle:'5439',plate:'0879NLG',started_at:'2026-12-07T08:12:34Z',ended_at:'2026-12-07T08:45:12Z',received_at:'2026-12-07T08:12:35Z',description:'Revisión',has_patient:false});
test('one sheet combines all zones, retains timestamps and filterable zone column',async()=>{
 const records=['Olot','Girona','Figueres','Blanes'].map((z,i)=>row(String(i),z));
 const received=await collectInoperabilityReport({scope:{role:'reports_viewer',lot},lot,zone:'',from,to,rpc:async(name,args)=>{
  assert.equal(name,'get_unit_inoperability_report');assert.equal(args.p_zone,null);assert.equal(args.p_lot,lot);return records;
 }});
 const wb=inoperabilityWorkbook(XLSX,received);
 const reread=XLSX.read(XLSX.write(wb,{type:'buffer',bookType:'xlsx'}),{type:'buffer'});
 assert.deepEqual(reread.SheetNames,['Inoperatividades']);
 const rows=XLSX.utils.sheet_to_json(reread.Sheets.Inoperatividades);
 assert.deepEqual(new Set(rows.map(r=>r.Zona)),new Set(['Olot','Girona','Figueres','Blanes']));
 assert.equal(rows[0].Inicio,'2026-12-07 09:12:34');assert.equal(rows[0].Fin,'2026-12-07 09:45:12');
 assert.equal(rows[0]['Matrícula vehículo'],'0879NLG');
 assert.deepEqual(records[0],row('0'));
});
test('supervisors cannot request all zones, other zones or another lot; no request sent',async()=>{
 let calls=0;const rpc=async()=>{calls++;return []};
 const scope={role:'supervisor',lot,zone:'Girona'};
 for(const [l,z] of [[lot,''],[lot,'Olot'],['Lot 7','Girona']])await assert.rejects(collectInoperabilityReport({scope,lot:l,zone:z,from,to,rpc}),/permiso/);
 assert.equal(calls,0);
 assert.deepEqual(await collectInoperabilityReport({scope,lot,zone:'Girona',from,to,rpc}),[]);
});
test('configured future deputy lots remain isolated without hardcoded names',async()=>{
 for(const lot of ['Lot 5','Lot 7','Lot 10']){
  const scope={role:'reports_viewer',lot};assert.ok(reportScopeValid(scope));
  const result=await collectInoperabilityReport({scope,lot,zone:'',from,to,rpc:async()=>[row('1','Test',lot)]});assert.equal(result.length,1);
  await assert.rejects(collectInoperabilityReport({scope,lot:'Other',zone:'',from,to,rpc:async()=>[]}),/permiso/);
 }
 assert.equal(!!reportScopeValid({role:'reports_viewer'}),false);
});
test('pagination, no partial export on error, foreign response denied, repeated page stops',async()=>{
 const scope={role:'reports_viewer',lot};const base={scope,lot,zone:'',from,to};
 const first=Array.from({length:1000},(_,i)=>row(String(i)));let offsets=[];
 const result=await collectInoperabilityReport({...base,rpc:async(n,a)=>{offsets.push(a.p_offset);return a.p_offset? [row('1000')]:first;}});
 assert.equal(result.length,1001);assert.deepEqual(offsets,[0,1000]);
 await assert.rejects(collectInoperabilityReport({...base,rpc:async(n,a)=>{if(a.p_offset)throw Error('offline');return first}}),/offline/);
 await assert.rejects(collectInoperabilityReport({...base,rpc:async()=>[row('1','Olot','Lot 7')]}),/ámbito/);
 await assert.rejects(collectInoperabilityReport({...base,rpc:async()=>first}),/avanzado/);
 await assert.rejects(collectInoperabilityReport({...base,scope:{role:'supervisor',lot,zone:'Girona'},zone:'Girona',rpc:async()=>[row('1','Olot')]}),/ámbito/);
});
