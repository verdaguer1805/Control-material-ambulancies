import test from 'node:test';
import assert from 'node:assert/strict';
import {kitItemsForDisplay,leftKitForDisplay,SVB_KIT_SEALS} from '../public/checklists/svb-kit-seals.js';
import {SVB_FRONT_WALL_SECTIONS} from '../public/checklists/svb-front-wall-data.js';
import {SVB_LEFT_WALL_SECTIONS,leftRequiredSections} from '../public/checklists/svb-left-wall-data.js';

test('birth kit seal is first below kit heading without changing catalog or answer keys',()=>{
 const section=SVB_LEFT_WALL_SECTIONS.find(s=>s.id===7);
 const before=JSON.stringify(section);
 const shown=kitItemsForDisplay(section.items,section.kit);
 assert.deepEqual(shown.slice(0,2),section.items.slice(0,2));
 assert.equal(shown[2],SVB_KIT_SEALS.parto);
 assert.equal(shown[3],section.kit.items[0]);
 assert.deepEqual([...shown].sort(),[...section.items].sort());
 assert.equal(JSON.stringify(section),before);
 const answers=Object.fromEntries(section.items.map(item=>[item,item===SVB_KIT_SEALS.parto?'issue':'ok']));
 assert.equal(answers[shown[2]],'issue');
 const old=leftRequiredSections([section],{},true)[0];
 const oldShown=kitItemsForDisplay(old.items,section.kit);
 assert.deepEqual(oldShown,old.items);
 assert.equal(oldShown.some(item=>item===SVB_KIT_SEALS.parto),false);
});

test('EPI, IMA and burns seals are first in their own kit, preserving other material order',()=>{
 for(const [id,seal] of [[2,SVB_KIT_SEALS.epi],[5,SVB_KIT_SEALS.ima]]){
  const section=SVB_LEFT_WALL_SECTIONS.find(s=>s.id===id),kit=leftKitForDisplay(section);
  const before=JSON.stringify(section),shown=kitItemsForDisplay(section.items,kit);
  assert.equal(shown.filter(i=>kit.items.includes(i))[0],seal);
  assert.deepEqual(shown.filter(i=>i!==seal),section.items.filter(i=>i!==seal));
  assert.equal(JSON.stringify(section),before);
 }
 const group=SVB_FRONT_WALL_SECTIONS.find(s=>s.id===2).groups.find(g=>g.title==='Kit de quemados');
 const before=JSON.stringify(group),shown=kitItemsForDisplay(group.items,group);
 assert.equal(shown[0],SVB_KIT_SEALS.quemados);
 assert.deepEqual(shown.slice(1),group.items.filter(i=>i!==SVB_KIT_SEALS.quemados));
 assert.equal(JSON.stringify(group),before);
});
