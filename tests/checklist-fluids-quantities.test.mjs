import test from 'node:test';
import assert from 'node:assert/strict';
import {SVB_FRONT_WALL_SECTIONS as front,SVB_FRONT_WALL_V1 as legacy,unitSvbFrontSections,pinSvbFrontVersion,frontRequiredSections,frontSectionStatus} from '../public/checklists/svb-front-wall-data.js';
import {SVB_FRONT_WALL_SECTIONS as source} from '../src/svb-front-wall-data.mjs';
import {SVB_LEFT_WALL_SECTIONS as left} from '../public/checklists/svb-left-wall-data.js';
import {SVB_DOOR_SECTIONS as door} from '../public/checklists/svb-door-data.js';
import {SVB_CABIN_ITEMS as cabin} from '../public/checklists/svb-cabin-data.js';
import {svbRightSections,pinSvbTemplate,pinSvbRightVersion} from '../public/checklists/svb-template.js';
import {svbReviewComplete,svbAnswerSnapshot} from '../public/checklists/svb-send-reminder.js';
import {BP_ITEMS,BP_ITEMS_V1,restoreBpDraft,bpPayload,bpSnapshot} from '../src/bp-operational.mjs';
import {auditItems,refreshPendingAudit,auditComplete,auditRequest} from '../src/vehicle-audit.mjs';
const memory=()=>{const m=new Map();return {m,getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)}};
const mark=sections=>Object.fromEntries(sections.filter(s=>!s.pendingDefinition).map(s=>[s.id,Object.fromEntries((s.groups?s.groups.flatMap(g=>g.items):s.items).map(i=>[i,'ok']))]));
const key=(c,z,v='9999')=>`cma_svb_${z}_${z==='right'?'zone':'wall'}_mobile_test_v1:${c.unit}:${c.guardCode}:${v}`;

test('front drawer 5 receives six adult masks while drawer 7 changes and all other sections stay identical',()=>{
 assert.deepEqual(front,source);
 const seven=front.find(s=>s.id===7).items;
 assert(seven.includes('Kit de vías · 2 unidades'));
 assert(seven.includes('Suero fisiológico 500 ml · 2 unidades'));
 assert.deepEqual(front.find(s=>s.id===8),legacy.find(s=>s.id===8));
 assert.deepEqual(front.find(s=>s.id===5).items,['Mascarilla de oxígeno de adulto · 6 unidades','Mascarilla de oxígeno de adulto con reservorio · 6 unidades']);
 for(const section of front.filter(s=>![5,7].includes(s.id)))assert.deepEqual(section,legacy.find(s=>s.id===section.id));
 for(const type of ['SVB','SVB 4x4'])assert.deepEqual(auditItems(type).filter(i=>i.id.startsWith('Zona frontal-7-')).map(i=>i.label),seven);
});

test('old partial drafts in ANY zone keep old front on reopen across all lots/zones/variants; next guard is new',()=>{
 for(const lot of ['Lot 5 · Girona - Alt Maresme','Lot 7','Lot 10'])for(const zone of ['Olot','Girona','Figueres','Blanes'])for(const type of ['SVB','SVB 4x4'])for(const startedZone of ['left','front','right','cabin','door']){
  const c={lot,zone,unit:'GLOCAL',guardCode:'081226',svbVariant:type},s=memory();
  pinSvbTemplate(s,c,'9999');pinSvbRightVersion(s,c,'9999');
  const partial={1:{'Material previo':'issue'}};s.setItem(key(c,startedZone),JSON.stringify(partial));
  const before=JSON.stringify([...s.m]);
  assert.deepEqual(unitSvbFrontSections(s,c,'9999'),legacy);
  assert.deepEqual(unitSvbFrontSections(s,c,'9999'),legacy);
  assert.equal(JSON.stringify([...s.m].filter(([k])=>!k.startsWith('cma_svb_front_version_v1:'))),before);
  assert.deepEqual(unitSvbFrontSections(s,{...c,guardCode:'091226'},'9999'),front);
 }
});

test('new version is pinned before marks and remains new after closing/reopening',()=>{
 const s=memory(),c={lot:'Lot 7',zone:'Zona 7',unit:'GLOCAL',guardCode:'081226',svbVariant:'SVB 4x4'};
 svbAnswerSnapshot(s,c,'9999');
 s.setItem(key(c,'left'),JSON.stringify({1:{test:'issue'}}));
 assert.equal(pinSvbFrontVersion(s,c,'9999'),2);
 assert.deepEqual(unitSvbFrontSections(s,c,'9999'),front);
 assert.deepEqual(unitSvbFrontSections(s,c,'9998'),front);
});

test('old completed SVB/4x4 reviews still send all original marks; new reviews require the new serum check',()=>{
 for(const type of ['SVB','SVB 4x4']){
  const answers={left:mark(left),front:mark(legacy),right:mark(svbRightSections(type)),door:mark(door),cabin:{1:Object.fromEntries(cabin.map(i=>[i,'ok']))},...(type==='SVB'?{_template:{type,version:2}}:{})};
  answers.front[7]['Kit de vías · 1 unidad']='issue';
  const before=JSON.stringify(answers);
  assert(svbReviewComplete(answers,false));assert(svbReviewComplete(answers,true));
  assert.equal(frontSectionStatus(frontRequiredSections(front,answers.front,false).find(s=>s.id===7),answers.front),'issue');
  assert.equal(JSON.stringify(answers),before);
  const updated={...answers,front:mark(front)};assert(svbReviewComplete(updated,false));
  delete updated.front[7]['Suero fisiológico 500 ml · 2 unidades'];assert.equal(svbReviewComplete(updated,false),false);
 }
});

test('BP new catalog changes only kit 67 and serum 248; old drafts keep quantities, marks, notes and sent fingerprint',()=>{
 for(const item of BP_ITEMS){const old=BP_ITEMS_V1.find(i=>i.id===item.id);assert.equal(item.section,old.section);if(!['bp-item-67','bp-item-248'].includes(item.id))assert.deepEqual(item,old);}
 assert.equal(BP_ITEMS.find(i=>i.id==='bp-item-67').label,'Kit de vías · 2 unidades');
 assert.equal(BP_ITEMS.find(i=>i.id==='bp-item-248').label,'Suero fisiológico de 500 ml · 4 unidades');
 const d={type:'Polivalente',vehicle:'5132',catalog:BP_ITEMS_V1,answers:Object.fromEntries(BP_ITEMS_V1.map(i=>[i.id,'ok'])),notes:{'bp-item-248':'Falta 1'},confirmedAt:'2026-12-08T08:03:00Z'};
 d.answers['bp-item-248']='issue';d.sentSnapshot=bpSnapshot(d);
 const reopened=restoreBpDraft(JSON.parse(JSON.stringify(d)));
 assert.deepEqual(reopened,d);assert.equal(bpSnapshot(reopened),d.sentSnapshot);
 assert.deepEqual(bpPayload(reopened).p_items.find(i=>i.id==='bp-item-248'),{...BP_ITEMS_V1.find(i=>i.id==='bp-item-248'),status:'issue',note:'Falta 1'});
 assert.deepEqual(restoreBpDraft({...d,catalog:undefined}).catalog,BP_ITEMS_V1);
 assert.throws(()=>restoreBpDraft({...d,catalog:[]}),/Borrador/);
 const partial={...d,answers:{...d.answers}};delete partial.answers['bp-item-67'];assert.throws(()=>bpPayload(restoreBpDraft(partial)),/Completa/);
});

test('SVB, 4x4 and BP pending auditor snapshots are never replaced, and remain sendable',()=>{
 for(const type of ['SVB','SVB 4x4','Polivalente']){
  const catalog=type==='Polivalente'?BP_ITEMS_V1:auditItems(type).filter(i=>!i.id.startsWith('Zona frontal-7-')).concat(legacy.find(s=>s.id===7).items.map((label,n)=>({id:`Zona frontal-7-0:${n}`,label,section:'Zona frontal · Compartimento 7'})));
  const draft={type,vehicle:'9999',catalog,answers:Object.fromEntries(catalog.map(i=>[i.id,'ok'])),notes:{[catalog[0].id]:'Nota anterior'}};
  draft.answers[catalog[0].id]='issue';
  const reopened=refreshPendingAudit(JSON.parse(JSON.stringify(draft)));
  assert.deepEqual(reopened,draft);assert(auditComplete(reopened));assert.equal(auditRequest(reopened).p_items[0].note,'Nota anterior');
 }
});
