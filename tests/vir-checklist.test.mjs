import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {VIR_CHECKLIST_VERSION,VIR_ITEMS,VIR_SECTIONS,createVirDraft,setVirItem,validateVirDraft,preserveVirDraft} from '../src/vir-checklist.mjs';
import {combinedTsuChecklists} from '../src/tsu-checklist-report.mjs';
import {checklistReportZoneState,checklistIncidentDetails} from '../src/checklist-report-format.mjs';
import {checklistReferenceSections} from '../src/checklist-reference.mjs';

test('VIR catalogue keeps the three photos, cabina without photo, and nested Schiller materials',()=>{
 assert.equal(VIR_CHECKLIST_VERSION,'VIR-v1');assert.equal(VIR_ITEMS.length,40);
 assert.equal(VIR_SECTIONS.filter(section=>section.image).length,3);assert.equal(VIR_SECTIONS.find(section=>section.id==='cabina-conduccion').image,null);
 assert.ok(VIR_ITEMS.some(item=>item.label==='Linterna + cono'));assert.equal(VIR_ITEMS.filter(item=>item.label==='Cargadores').length,1);
 assert.ok(VIR_ITEMS.some(item=>item.label==='Cargadores · 2 unidades'));
 const cabina=VIR_SECTIONS.find(section=>section.id==='cabina-conduccion');
 assert.equal(cabina.points.length,1);assert.equal(cabina.points[0].number,undefined);assert.equal(cabina.points[0].materials.length,11);
 assert.ok(!cabina.points[0].materials.some(item=>item.label==='Tarjeta Trueta'));
 assert.ok(VIR_ITEMS.some(item=>item.label==='Tarjeta acceso Trueta'));
 const compartment7=VIR_SECTIONS.find(section=>section.id==='parte-posterior').points.find(point=>point.number===7);
 assert.deepEqual(compartment7.materials.map(item=>item.label),['Schiller','Respirador','Aspirador de secreciones']);
 const schiller=compartment7.materials.find(item=>item.id==='vir-posterior-7-schiller');
 assert.deepEqual(schiller.subgroups.map(group=>group.title),['Bolsillo central','Bolsillo lateral derecho','Bolsillo lateral izquierdo']);
 assert.equal(schiller.subgroups[0].materials.length,4);assert.equal(schiller.subgroups[1].materials.length,4);assert.equal(schiller.subgroups[2].materials.length,3);
 assert.ok(VIR_ITEMS.some(item=>item.label==='Bomba de perfusión + soporte'));
 assert.ok(VIR_ITEMS.some(item=>item.label==='Aspirador de secreciones'));
 const map=readFileSync(new URL('../src/VirChecklistMap.jsx',import.meta.url),'utf8');
 assert.match(map,/Bolsillos del Schiller/);assert.match(map,/Materiales bajo el compartimento/);
});

test('VIR drafts preserve earlier answers and cap notes without accepting grey items',()=>{
 const draft=createVirDraft({unit:'G305',lot:'Lot 5 · Girona - Alt Maresme',zone:'Olot'});
 const marked=setVirItem(draft,VIR_ITEMS[0].id,'issue','x'.repeat(80));
 assert.equal(marked.notes[VIR_ITEMS[0].id].length,50);assert.equal(validateVirDraft(marked).valid,false);
 const completed=VIR_ITEMS.reduce((value,item)=>setVirItem(value,item.id,'ok'),marked);
 assert.equal(validateVirDraft(completed).valid,true);
 const restored=preserveVirDraft({...completed,answers:{[VIR_ITEMS[0].id]:'issue'},notes:{[VIR_ITEMS[0].id]:'Falta'}},{unit:'G305',lot:'Lot 5 · Girona - Alt Maresme',zone:'Olot'});
 assert.equal(restored.answers[VIR_ITEMS[0].id],'issue');assert.equal(restored.notes[VIR_ITEMS[0].id],'Falta');
});

test('VIR reference keeps nested pocket groups and one unnumbered cabina section',()=>{
 const sections=checklistReferenceSections('VIR');
 const posterior=sections.find(section=>section.key==='VIR:parte-posterior');
 const cabina=sections.find(section=>section.key==='VIR:cabina-conduccion');
 assert.ok(posterior.groups.some(group=>group.title==='Compartimento 7' && group.items.includes('Schiller') && group.items.includes('Respirador') && group.items.includes('Aspirador de secreciones')));
 assert.ok(posterior.groups.some(group=>group.title==='Compartimento 7 · Schiller · Bolsillo central'));
 assert.equal(cabina.groups.length,1);assert.equal(cabina.groups[0].title,'');assert.equal(cabina.groups[0].items.length,11);assert.ok(!cabina.groups[0].items.includes('Tarjeta Trueta'));
});

test('VIR submissions join the TSU report, show one VIR state and retain incident notes',()=>{
 const vir={unit:'G305',lot:'Lot 5 · Girona - Alt Maresme',zone:'Olot',vehicle_label:'5305',guard_started_at:'2026-12-17T06:00:00Z',submitted_at:'2026-12-17T08:00:00Z',answers:{vir:{'Parte posterior':{'Maleta IMA':'issue'}}},notes:{vir:{'Parte posterior':{'Maleta IMA':'Falta'}}}};
 const rows=combinedTsuChecklists([],[],[{unit:'G305',first_date:'2026-12-17'}],'2026-12-17','2026-12-17',[],[vir]);
 assert.equal(rows[0].checklist_type,'VIR');assert.equal(checklistReportZoneState(rows[0],'vir',false),'Con incidencia');assert.equal(checklistReportZoneState(rows[0],'left',false),'—');
 const details=checklistIncidentDetails(rows);
 assert.equal(details[0].material,'Maleta IMA');assert.match(details[0].note,/Falta/);
});

test('VIR SQL is additive, server-authorized, idempotent and report-scoped',()=>{
 const sql=readFileSync(new URL('../sql/vir-checklist-v1.sql',import.meta.url),'utf8');
 assert.match(sql,/create table if not exists public\.vir_checklist_submissions/);assert.match(sql,/for share of a/);assert.match(sql,/pg_advisory_xact_lock/);assert.match(sql,/VIR_SUBMISSION_CONFLICT/);assert.match(sql,/admin_can_read_reports_zone/);assert.match(sql,/Linterna \+ cono/);
 const encoded=sql.match(/select '(\[[\s\S]*?\])'::jsonb;/)?.[1];
 assert.ok(encoded,'No s’ha trobat el catàleg VIR SQL');
 const serverCatalog=JSON.parse(encoded);
 const catalogPairs=catalog=>catalog.map(item=>[item.id,item.label]).sort((a,b)=>a[0].localeCompare(b[0]));
 assert.deepEqual(catalogPairs(serverCatalog),catalogPairs(VIR_ITEMS));
 const patchSql=readFileSync(new URL('../sql/vir-checklist-materials-v1.sql',import.meta.url),'utf8');
 const patchCatalog=JSON.parse(patchSql.match(/select '(\[[\s\S]*?\])'::jsonb;/)?.[1]||'null');
 assert.deepEqual(catalogPairs(patchCatalog),catalogPairs(VIR_ITEMS));
 const nestedSql=readFileSync(new URL('../sql/vir-checklist-materials-nested-v1.sql',import.meta.url),'utf8');
 const nestedCatalog=JSON.parse(nestedSql.match(/select '(\[[\s\S]*?\])'::jsonb;/)?.[1]||'null');
 assert.deepEqual(catalogPairs(nestedCatalog),catalogPairs(VIR_ITEMS));
 assert.equal(nestedCatalog.filter(item=>item.parent==='vir-posterior-7-schiller').length,11);
 assert.ok(nestedCatalog.filter(item=>item.parent==='vir-posterior-7-schiller').every(item=>item.group));
 assert.doesNotMatch(sql,/(?:update|delete from|insert into|truncate)\s+public\.(?:warehouse_inventory|svb_checklist_submissions|bp_checklist_submissions|tsnu_shift_sessions)/i);
});
