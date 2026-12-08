import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {checklistItemDisplayName} from '../public/checklists/checklist-item-display.js';
import {materialDisplayName} from '../src/material-display.mjs';
import {CHECKLIST_REFERENCE_TYPES,checklistReferenceSections,filterChecklistReference} from '../src/checklist-reference.mjs';
import {SVB_FRONT_WALL_SECTIONS,SVB_FRONT_WALL_V1,frontSectionStatus} from '../src/svb-front-wall-data.mjs';
import {frontSectionStatus as mobileStatus} from '../public/checklists/svb-front-wall-data.js';
import {auditItems,refreshPendingAudit} from '../src/vehicle-audit.mjs';

const old='Kit de vías · 1 unidad', updated='Kit de venoclisis · 1 unidad';
test('display alias changes only the kit name, preserving quantities and unrelated names',()=>{
  for(const name of ['Kit de vías','Kit de vias','KIT DE VÍAS'])assert.equal(checklistItemDisplayName(name),'Kit de venoclisis');
  assert.equal(checklistItemDisplayName(old),updated);
  assert.equal(materialDisplayName(old),updated);
  assert.equal(checklistItemDisplayName(updated),updated);
  assert.equal(checklistItemDisplayName('Kit de vías respiratorias'), 'Kit de vías respiratorias');
  assert.equal(checklistItemDisplayName('Vías aéreas'),'Vías aéreas');
});
test('every reference checklist uses the display alias without modifying operational catalogs',()=>{
  const found=[];
  for(const [type] of CHECKLIST_REFERENCE_TYPES){
    const sections=checklistReferenceSections(type);
    const labels=sections.flatMap(s=>s.groups.flatMap(g=>g.items));
    assert(!labels.some(label=>/^kit de v[ií]as\b/i.test(label)),type);
    if(labels.some(label=>label.startsWith('Kit de venoclisis · ')))found.push(type);
  }
  assert.deepEqual(found,['SVB','SVB 4x4','BP']);
  assert(SVB_FRONT_WALL_SECTIONS.find(s=>s.id===7).items.includes('Kit de vías · 2 unidades'));
  assert(filterChecklistReference(checklistReferenceSections('SVB'),'Zona frontal','venoclisis').some(s=>s.key==='Zona frontal:7'));
});
test('started and confirmed SVB answer keys remain valid for normal and 4x4 checklists',()=>{
  const section=SVB_FRONT_WALL_V1.find(s=>s.id===7);
  for(const status of ['ok','issue']){
    const answers={7:Object.fromEntries(section.items.map(item=>[item,item===old?status:'ok']))};
    const before=JSON.stringify(answers);
    section.items.map(checklistItemDisplayName);
    assert.equal(frontSectionStatus(section,answers),status);
    assert.equal(mobileStatus(section,answers),status);
    assert.equal(JSON.stringify(answers),before);
    assert(!Object.hasOwn(answers[7],updated));
  }
});
test('BP audit refresh preserves saved kit marks and notes, with the original id and label',()=>{
  const catalog=auditItems('Polivalente').map(i=>i.id==='bp-item-67'?{...i,label:old}:i);
  const item=catalog.find(i=>i.id==='bp-item-67');
  assert.equal(item.label,old);
  const draft={type:'Polivalente',catalog,answers:{[item.id]:'issue'},notes:{[item.id]:'Falta 1'},confirmedAt:null};
  const refreshed=refreshPendingAudit(draft);
  assert.equal(refreshed.answers[item.id],'issue');
  assert.equal(refreshed.notes[item.id],'Falta 1');
  assert.equal(checklistItemDisplayName(refreshed.catalog.find(i=>i.id===item.id).label),updated);
});
test('unit and auditor renderers use aliases only for presentation and cache the offline helper',()=>{
  const read=p=>fs.readFileSync(new URL(p,import.meta.url),'utf8');
  const front=read('../public/svb-front-preview.html');
  assert(front.includes('<strong>${checklistItemDisplayName(item)}</strong>'));
  assert(front.includes('answers[id]?.[item]'));
  assert(front.includes('mark(item,"ok")'));
  assert(front.includes("section:id,item,status:value"));
  assert(read('../src/BpChecklistMap.jsx').includes('<strong>{checklistItemDisplayName(i.label)}</strong>'));
  assert(read('../src/VehicleAuditMap.jsx').includes('<strong>{materialDisplayName(item.label)}</strong>'));
  assert(read('../public/sw.js').includes('APP_SHELL.push("./checklists/checklist-item-display.js")'));
});
