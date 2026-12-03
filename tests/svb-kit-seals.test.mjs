import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {SVB_KIT_SEALS,isSvbKitSeal,markSvbMaterialsCorrect} from '../public/checklists/svb-kit-seals.js';
import {SVB_LEFT_WALL_SECTIONS as left,leftRequiredSections,sectionStatus} from '../public/checklists/svb-left-wall-data.js';
import {SVB_FRONT_WALL_SECTIONS as front,frontRequiredSections,frontSectionStatus} from '../public/checklists/svb-front-wall-data.js';
import {auditItems,auditComplete,auditRequest,refreshPendingAudit,markAuditGroupCorrect} from '../src/vehicle-audit.mjs';
import {checklistReferenceSections} from '../src/checklist-reference.mjs';
const items=s=>s.groups?s.groups.flatMap(g=>g.items):s.items;

test('four explicit seal checks share the same labels in both SVB variants, units, auditors and consultation',()=>{
 const expected=Object.values(SVB_KIT_SEALS).sort();
 assert.deepEqual([...left,...front].flatMap(items).filter(isSvbKitSeal).sort(),expected);
 for(const type of ['SVB','SVB 4x4']){
  assert.deepEqual(auditItems(type).map(i=>i.label).filter(isSvbKitSeal).sort(),expected);
  assert.deepEqual(checklistReferenceSections(type).flatMap(s=>s.groups.flatMap(g=>g.items)).filter(isSvbKitSeal).sort(),expected);
 }
 assert.equal(left.find(s=>s.id===2).items.at(-1),SVB_KIT_SEALS.epi);
 assert.equal(left.find(s=>s.id===5).items.at(-1),SVB_KIT_SEALS.ima);
 assert.equal(left.find(s=>s.id===7).items.at(-1),SVB_KIT_SEALS.parto);
 assert.equal(front.find(s=>s.id===2).groups.find(g=>g.title==='Kit de quemados').items.at(-1),SVB_KIT_SEALS.quemados);
 for(const type of ['TSNU','Polivalente'])assert.equal(auditItems(type,'T1733').some(i=>isSvbKitSeal(i.label)),false);
});

test('bulk marking never invents or changes a seal; explicit No completes the section as an incident',()=>{
 for(const section of [...left,...front].filter(s=>items(s).some(isSvbKitSeal))){
  const seal=items(section).find(isSvbKitSeal),status=left.includes(section)?sectionStatus:frontSectionStatus;
  const answers=markSvbMaterialsCorrect(items(section));
  assert.equal(answers[seal],undefined);
  assert.equal(status(section,{[section.id]:answers}),'pending');
  answers[seal]='issue';
  const next=markSvbMaterialsCorrect(items(section),answers);
  assert.equal(next[seal],'issue');assert.equal(status(section,{[section.id]:next}),'issue');
  next[seal]='ok';assert.equal(status(section,{[section.id]:next}),'ok');
  assert.equal(answers[seal],'issue','bulk helper must not mutate previous answers');
 }
});

test('new checks append stable audit IDs and frozen old audits keep their exact catalog and answers',()=>{
 for(const type of ['SVB','SVB 4x4']){
  const catalog=auditItems(type),oldCatalog=catalog.filter(i=>!isSvbKitSeal(i.label));
  const old={id:'legacy',type,vehicle:'5439',catalog:oldCatalog,answers:Object.fromEntries(oldCatalog.map(i=>[i.id,'ok'])),notes:{}};
  assert.equal(refreshPendingAudit(old),old);assert.equal(auditComplete(old),true);
  assert.equal(auditRequest(old).p_items.length,oldCatalog.length);
  assert.equal(new Set(catalog.map(i=>i.id)).size,catalog.length);
  for(const section of new Set(oldCatalog.map(i=>i.id.split(':')[0]))){
   const ids=oldCatalog.filter(i=>i.id.startsWith(section+':')).map(i=>Number(i.id.split(':').at(-1)));
   assert.deepEqual(ids,ids.map((_,n)=>n));
  }
 }
});

test('auditor No survives saving, reopening, bulk marking and submission payload',()=>{
 let draft={id:'new',type:'SVB',vehicle:'5439',catalog:auditItems('SVB'),answers:{},notes:{}};
 for(const group of new Set(draft.catalog.map(i=>i.id.split(':')[0])))draft=markAuditGroupCorrect(draft,group);
 assert.equal(auditComplete(draft),false);
 for(const item of draft.catalog.filter(i=>isSvbKitSeal(i.label)))draft.answers[item.id]='issue';
 draft=JSON.parse(JSON.stringify(draft));
 for(const group of new Set(draft.catalog.map(i=>i.id.split(':')[0])))draft=markAuditGroupCorrect(draft,group);
 assert.equal(auditComplete(draft),true);
 assert.equal(auditRequest(draft).p_items.filter(i=>isSvbKitSeal(i.label)&&i.status==='issue').length,4);
});

test('confirmed historical unit checklists do not reopen for unanswered seals and existing answers are not changed',()=>{
 for(const [sections,required,status] of [[left,leftRequiredSections,sectionStatus],[front,frontRequiredSections,frontSectionStatus]]){
  const answers=Object.fromEntries(sections.map(s=>[s.id,Object.fromEntries(items(s).filter(i=>!isSvbKitSeal(i)).map(i=>[i,'ok']))]));
  const before=JSON.stringify(answers);
  assert.ok(required(sections,answers,true).every(s=>status(s,answers)==='ok'));
  assert.equal(JSON.stringify(answers),before);
  assert.ok(required(sections,answers,false).some(s=>status(s,answers)==='pending'));
  const section=sections.find(s=>items(s).some(isSvbKitSeal)),seal=items(section).find(isSvbKitSeal);
  answers[section.id][seal]='issue';
  assert.equal(status(required(sections,answers,true).find(s=>s.id===section.id),answers),'issue');
 }
});

test('offline shell includes the seal helper and both unit pages use explicit Sí / No plus safe bulk marking',()=>{
 const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
 assert.match(read('public/sw.js'),/APP_SHELL.push\("\.\/checklists\/svb-kit-seals.js"\)/);
 for(const page of ['public/svb-preview.html','public/svb-front-preview.html']){
  const html=read(page);assert.match(html,/isSvbKitSeal\(item\)\?"Sí":"✓"/);assert.match(html,/isSvbKitSeal\(item\)\?"No":"✕"/);
  assert.match(html,/markSvbMaterialsCorrect/);
 }
});
