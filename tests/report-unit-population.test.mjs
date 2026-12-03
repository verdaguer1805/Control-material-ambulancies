import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import XLSX from 'xlsx-js-style';
import {LOTS} from '../src/data.js';
import {reportUnitPopulation} from '../src/report-unit-population.mjs';
import {checklistReportWidths,addChecklistIncidentDetails} from '../src/checklist-report-format.mjs';

const lot='Lot 5 · Girona - Alt Maresme';
test('population uses configured unit base in every existing lot and zone',()=>{
 for(const [lotName,zones] of Object.entries(LOTS))for(const [zone,units] of Object.entries(zones))
  for(const [unit,population] of Object.entries(units))
   assert.equal(reportUnitPopulation(LOTS,lotName,zone,unit),population);
 for(const [unit,population] of [['G450','Olot'],['G452','Campdevànol'],['G453','Camprodon'],['G413','Banyoles']])
  assert.equal(reportUnitPopulation(LOTS,lot,'Olot',unit),population);
 assert.equal(reportUnitPopulation(LOTS,lot,'Figueres','G462'),'Cadaqués');
 assert.equal(reportUnitPopulation(LOTS,lot,'Olot',' g452 '),'Campdevànol');
});

test('identical indicative in future lots or zones cannot leak another population',()=>{
 const catalog={A:{North:{G450:'Town A'},South:{G450:'Town B'}},B:{North:{G450:'Town C'}}};
 assert.equal(reportUnitPopulation(catalog,'A','North','G450'),'Town A');
 assert.equal(reportUnitPopulation(catalog,'A','South','G450'),'Town B');
 assert.equal(reportUnitPopulation(catalog,'B','North','G450'),'Town C');
 for(const args of [['B','South','G450'],['C','North','G450'],['A','North','G999']])
  assert.equal(reportUnitPopulation(catalog,...args),'');
 assert.equal(reportUnitPopulation(LOTS,'Lot 10 · Penedès','Olot','G450'),'');
 assert.equal(reportUnitPopulation(LOTS,lot,'Girona','G452'),'');
});

test('production column is between Unidad and Checklist and uses the selected report scope',()=>{
 const source=readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8');
 assert.match(source,/Unidad: checklist\.unit,\s+Población: reportUnitPopulation\(LOTS, checklist\.lot \|\| exportLot, checklist\.zone \|\| exportZone, checklist\.unit\),\s+Checklist:/);
});

test('Excel population, colours and collapsed incidence details survive serialization',()=>{
 const records=[{unit:'G452',answers:{right:{7:{Pinzas:'issue'}}}},{unit:'BP52',answers:{}}];
 const before=JSON.stringify(records);
 const rows=records.map((record,i)=>({Fecha:'03/12/2026','Inicio de guardia':'07:00',Unidad:record.unit,
  Población:reportUnitPopulation(LOTS,lot,'Olot',record.unit),Checklist:i?'BP · Polivalente':'SVB 4x4',
  Vehículo:i?'5132':'5440',Estado:i?'No realizado':'Con incidencia',Incidencias:i?'—':'Pinzas'}));
 const sheet=XLSX.utils.json_to_sheet(rows);
 sheet['!cols']=checklistReportWidths(rows).map(wch=>({wch}));
 addChecklistIncidentDetails(XLSX,sheet,rows,records,value=>value);
 assert.deepEqual([sheet.C1.v,sheet.D1.v,sheet.E1.v],['Unidad','Población','Checklist']);
 assert.equal(sheet.D2.v,'Campdevànol');assert.equal(sheet.D4.v,'Olot');
 assert.equal(sheet.F3.v,'Pinzas');assert.equal(sheet.B3.v,'Zona derecha · Compartimento 7');
 assert.equal(sheet.H2.v,'+ Desplegar (1)');assert.equal(sheet.D2.s.fill.fgColor.rgb,'F8CDCD');
 assert.equal(sheet.D4.s.fill.fgColor.rgb,'FFFFFF');assert.equal(sheet['!cols'][3].wch,32);
 const book=XLSX.utils.book_new();XLSX.utils.book_append_sheet(book,sheet,'Checklist SVB');
 const saved=XLSX.read(XLSX.write(book,{type:'buffer',bookType:'xlsx'}),{type:'buffer',cellStyles:true});
 const actual=saved.Sheets['Checklist SVB'];
 assert.equal(actual.D2.v,'Campdevànol');assert.equal(actual.F3.v,'Pinzas');
 assert.equal(actual['!rows'][2].hidden,true);assert.equal(actual['!rows'][2].level,1);
 assert.deepEqual(XLSX.utils.sheet_to_json(actual,{skipHidden:true}).map(row=>row.Población),['Campdevànol','Olot']);
 assert.equal(JSON.stringify(records),before);
});
