import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import XLSX from 'xlsx-js-style';
import {LOTS} from '../src/data.js';
import {reportUnitReinforcement} from '../src/report-unit-reinforcement.mjs';
import {addChecklistIncidentDetails,checklistReportWidths} from '../src/checklist-report-format.mjs';
const lot='Lot 5 · Girona - Alt Maresme';
test('the eight confirmed PIUC indicatives are report-only and scoped to Lot 5',()=>{
 const piuc=['G437','G438','G439','G445','G446','G469','G477','G478'];
 for(const unit of piuc){
  assert.equal(reportUnitReinforcement(lot,'Figueres',unit),'PIUC');
  for(const zone of ['Girona','Olot','Blanes'])assert.equal(reportUnitReinforcement(lot,zone,unit),'PIUC');
  for(const other of ['Lot 7','Lot 10',''])assert.equal(reportUnitReinforcement(other,'Figueres',unit),'');
 }
 assert.equal(reportUnitReinforcement(lot,'Figueres',' g437 '),'PIUC');
 for(const unit of ['G460','BP50','B1103','T1716',null,'437'])assert.equal(reportUnitReinforcement(lot,'Figueres',unit),'');
});
test('PIUC column survives Excel export and incidence grouping without changing answers',()=>{
 const records=[{unit:'G469',answers:{right:{7:{Pinzas:'issue'}}}},{unit:'G437',answers:{}},{unit:'G460',answers:{}}];
 const before=JSON.stringify(records);
 const rows=records.map((r,i)=>({Fecha:'07/12/2026','Inicio de guardia':'07:00',Unidad:r.unit,Población:LOTS[lot].Figueres[r.unit],Checklist:'SVB',Refuerzo:reportUnitReinforcement(lot,'Figueres',r.unit),Vehículo:'',Estado:i?'No realizado':'Con incidencia',Incidencias:i?'—':'Pinzas'}));
 const sheet=XLSX.utils.json_to_sheet(rows);sheet['!cols']=checklistReportWidths(rows).map(wch=>({wch}));
 addChecklistIncidentDetails(XLSX,sheet,rows,records,x=>x);
 assert.equal(sheet.F1.v,'Refuerzo');assert.equal(sheet.F2.v,'PIUC');assert.equal(sheet.G3.v,'Pinzas');
 assert.equal(sheet.F4.v,'PIUC');assert.equal(sheet.F5.v,'');
 assert.equal(sheet.F2.s.fill.fgColor.rgb,'F8CDCD');assert.equal(sheet['!rows'][2].hidden,true);
 const book=XLSX.utils.book_new();XLSX.utils.book_append_sheet(book,sheet,'Checklist SVB');
 const restored=XLSX.read(XLSX.write(book,{type:'buffer',bookType:'xlsx'}),{type:'buffer',cellStyles:true});
 assert.deepEqual(XLSX.utils.sheet_to_json(restored.Sheets['Checklist SVB'],{skipHidden:true}).map(r=>r.Refuerzo),['PIUC','PIUC','']);
 assert.equal(JSON.stringify(records),before);
});
test('production uses record lot and zone before selected report fallback',()=>{
 const source=readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8');
 assert.match(source,/Refuerzo: reportUnitReinforcement\(checklist\.lot \|\| exportLot, checklist\.zone \|\| exportZone, checklist\.unit\)/);
});
