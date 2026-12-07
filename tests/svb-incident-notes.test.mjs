import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {SVB_NOTE_LIMIT,svbNoteId,svbNotesKey,readSvbNotes,writeSvbNote,svbNotesForAnswers} from '../public/checklists/svb-incident-notes.js';
import {svbAnswerSnapshot,rememberSvbSubmission} from '../public/checklists/svb-send-reminder.js';
import {unitProfileTransitionIssue} from '../src/mobile-profile-local.mjs';
import {checklistIncidentDetails,addChecklistIncidentDetails} from '../src/checklist-report-format.mjs';
import XLSX from 'xlsx-js-style';
const storage=()=>{const m=new Map();return {m,get length(){return m.size;},key:i=>[...m.keys()][i],getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)}};
const context={lot:'Lot 5',zone:'Olot',unit:'GTEST',guardCode:'071226',svbVariant:'SVB'};

test('50 character limit; notes are optional; errors never overwrite stored data',()=>{
 const s=storage();assert.equal(SVB_NOTE_LIMIT,50);assert.deepEqual(readSvbNotes(s,context,'9999'),{});
 writeSvbNote(s,context,'9999','left',1,'Gasas','á'.repeat(50));const before=[...s.m];
 assert.throws(()=>writeSvbNote(s,context,'9999','left',1,'Gasas','a'.repeat(51)));
 assert.deepEqual([...s.m],before);
 s.setItem(svbNotesKey(context,'9999'),'{broken');
 assert.throws(()=>writeSvbNote(s,context,'9999','left',1,'Gasas','Nueva'));
 assert.equal(s.getItem(svbNotesKey(context,'9999')),'{broken');
 const broken={getItem:()=>null,setItem:()=>{throw Error('QuotaExceededError')}};
 assert.throws(()=>writeSvbNote(broken,context,'9999','left',1,'Gasas','Falta'));
});

test('notes isolated by lot, zone, unit, guard and vehicle; never migrate or alter begun templates',()=>{
 for(const lot of ['Lot 5','Lot 7','Lot 10'])for(const zone of ['Olot','Girona','Figueres','Blanes','Otra zona'])for(const type of ['SVB','SVB 4x4']){
  const c={...context,lot,zone,svbVariant:type},s=storage(),scope=`${c.unit}:${c.guardCode}:9999`;
  s.setItem(`cma_svb_template_v1:${lot}:${scope}`,type);
  s.setItem(`cma_svb_right_version_v1:${lot}:${scope}`,'1');
  const key=`cma_svb_left_wall_mobile_test_v1:${scope}`,old='{"1":{"Material antiguo":"issue","Otro":"ok"}}';s.setItem(key,old);
  const initial=svbAnswerSnapshot(s,c,'9999');assert.ok(!('_notes'in initial));
  writeSvbNote(s,c,'9999','left',1,'Material antiguo','Faltan 2 unidades');
  const reopened=svbAnswerSnapshot(s,c,'9999');assert.deepEqual(reopened.left,initial.left);
  assert.deepEqual(reopened._template,initial._template);assert.equal(s.getItem(key),old);
  assert.equal(reopened._notes[svbNoteId('left',1,'Material antiguo')],'Faltan 2 unidades');
  for(const field of ['lot','zone','unit','guardCode'])assert.deepEqual(readSvbNotes(s,{...c,[field]:'OTHER'},'9999'),{});
  assert.deepEqual(readSvbNotes(s,c,'1111'),{});
  const roundtrip=JSON.parse(JSON.stringify(reopened));assert.deepEqual(roundtrip,reopened);
 }
});

test('correcting a mark hides its note in payload without deleting it; notes-only edits remain pending',()=>{
 const s=storage(),scope=`${context.unit}:${context.guardCode}:9999`;
 const key=`cma_svb_left_wall_mobile_test_v1:${scope}`;s.setItem(key,'{"1":{"Gasas":"issue"}}');
 s.setItem(`cma_svb_submitted_v1:${scope}`,'2026-12-07');
 const initial=svbAnswerSnapshot(s,context,'9999');rememberSvbSubmission(s,context,'9999',initial);
 assert.equal(unitProfileTransitionIssue(s),'');
 writeSvbNote(s,context,'9999','left',1,'Gasas','Faltan 2');
 assert.match(unitProfileTransitionIssue(s),/observaciones/);
 const current=svbAnswerSnapshot(s,context,'9999');rememberSvbSubmission(s,context,'9999',current);
 assert.equal(unitProfileTransitionIssue(s),'');
 assert.deepEqual(svbNotesForAnswers(s,context,'9999',{left:{1:{Gasas:'ok'}}}),{});
 assert.equal(readSvbNotes(s,context,'9999')[svbNoteId('left',1,'Gasas')],'Faltan 2');
});

test('notes exported as literal text next to incident; old reports identical and no extra incident',()=>{
 const answers={left:{1:{Gasas:'issue',Otro:'ok'}}};
 const original=checklistIncidentDetails([{answers}]);assert.equal(original.length,1);assert.ok(!('note'in original[0]));
 answers._notes={[svbNoteId('left',1,'Gasas')]:'<b>Faltan 2</b>',[svbNoteId('left',1,'Otro')]:'No mostrar'};
 const details=checklistIncidentDetails([{answers}]);assert.equal(details.length,1);assert.equal(details[0].note,'<b>Faltan 2</b>');
 const rows=[{Fecha:'07/12/2026',Unidad:'GTEST',Población:'Test',Checklist:'SVB',Vehículo:'9999',Estado:'Con incidencia',Incidencias:'1'}];
 const sheet=XLSX.utils.json_to_sheet(rows);addChecklistIncidentDetails(XLSX,sheet,rows,[{answers}]);
 assert.ok(XLSX.utils.sheet_to_json(sheet,{header:1}).flat().includes('Gasas — <b>Faltan 2</b>'));
});

test('all five unit zones use same optional editor; both modules cached offline; no per-keystroke network',()=>{
 for(const file of ['public/svb-preview.html','public/svb-front-preview.html','public/svb-right-preview.html','public/svb-door-preview.html','public/checklists/svb-cabin.js'])
  assert.match(readFileSync(new URL('../'+file,import.meta.url),'utf8'),/appendSvbIncidentNote\(row/);
 const ui=readFileSync(new URL('../public/checklists/svb-incident-notes-ui.js',import.meta.url),'utf8');
 assert.match(ui,/input.maxLength=SVB_NOTE_LIMIT/);assert.doesNotMatch(ui,/fetch\(|\.rpc\(/);
 const sw=readFileSync(new URL('../public/sw.js',import.meta.url),'utf8');assert.match(sw,/svb-incident-notes-ui.js/);assert.match(sw,/svb-incident-notes.js/);
});
