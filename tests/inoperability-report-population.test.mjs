import test from 'node:test';
import assert from 'node:assert/strict';
import XLSX from 'xlsx-js-style';
import {inoperabilityReportRows} from '../src/unit-operability-report.mjs';
import {inoperabilityWorkbook} from '../src/inoperability-report-download.mjs';
const lot='Lot 5 · Girona - Alt Maresme';
test('inoperability population belongs to the unit, not its temporary vehicle or zone',()=>{
 const records=[{lot,zone:'Olot',unit:'G450',vehicle:'5413'},
  {lot,zone:'Olot',unit:'G452',vehicle:'5440'},
  {lot,zone:'Girona',unit:'G415',vehicle:'5415'}];
 const before=JSON.stringify(records),rows=inoperabilityReportRows(records);
 assert.deepEqual(rows.map(r=>r.Población),['Olot','Campdevànol','Girona']);
 assert.equal(JSON.stringify(records),before);
 const keys=Object.keys(rows[0]);assert.equal(keys[keys.indexOf('Indicativo CECOS / unidad')+1],'Población');
});
test('population stays within its exact lot and zone, including future lots',()=>{
 const lots={A:{North:{G450:'Town A'},South:{G450:'Town B'}},B:{North:{G450:'Town C'}}};
 const records=[{lot:'A',zone:'North',unit:'G450'},{lot:'A',zone:'South',unit:'G450'},{lot:'B',zone:'North',unit:'G450'},{lot:'B',zone:'South',unit:'G450'},{lot:'Unknown',zone:'North',unit:'G450'}];
 assert.deepEqual(inoperabilityReportRows(records,lots).map(r=>r.Población),['Town A','Town B','Town C','','']);
});
test('single-sheet Excel serializes population and retains historical dates and vehicle',()=>{
 const records=[{lot,zone:'Olot',unit:'G450',vehicle:'5413',plate:'9528NLB',started_at:'2026-11-07T20:08:15.754Z',ended_at:'2026-11-07T21:05:24.585Z'}];
 const workbook=inoperabilityWorkbook(XLSX,records);
 assert.equal(workbook.Sheets.Inoperatividades['!cols'].length,17);
 const parsed=XLSX.read(XLSX.write(workbook,{bookType:'xlsx',type:'buffer'}),{type:'buffer'});
 assert.deepEqual(parsed.SheetNames,['Inoperatividades']);
 const [row]=XLSX.utils.sheet_to_json(parsed.Sheets.Inoperatividades);
 assert.equal(row.Población,'Olot');assert.equal(row['Indicativo vehículo'],'5413');
 assert.equal(row['Matrícula vehículo'],'9528NLB');assert.equal(row.Inicio,'2026-11-07 21:08:15');assert.equal(row.Fin,'2026-11-07 22:05:24');
});
