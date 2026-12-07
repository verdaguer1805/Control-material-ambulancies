import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {B1103_CURRENT_VERSION,b1103RevisedGroups,b1103PhotoZones,b1103PointItems,b1103PointStatus} from '../src/b1103-revised.mjs';
import {checklistItems,completeDemo} from '../src/checklist-demo.mjs';
import {auditItems,refreshPendingAudit} from '../src/vehicle-audit.mjs';
import {tsnuChecklistItems} from '../src/tsnu-checklist-catalog.mjs';
test('B1103 revised photos: requested grouping and labels, no invented ramp quantity',()=>{
 const zones=b1103PhotoZones(B1103_CURRENT_VERSION);
 assert.deepEqual(zones.map(z=>z.points.length),[2,2,1,8,12]);
 assert.deepEqual(b1103PointItems(zones[1],2,B1103_CURRENT_VERSION).map(i=>i.label),['Rampa de asistencia']);
 const oxygen=b1103PointItems(zones[0],2,B1103_CURRENT_VERSION);
 assert.equal(oxygen.length,2);assert.ok(oxygen.every(i=>i.label.endsWith('2 unidades')));
 assert.equal(b1103PointStatus(zones[0],2,B1103_CURRENT_VERSION,{[oxygen[0].key]:'ok'}),'pending');
 assert.equal(b1103PointStatus(zones[0],2,B1103_CURRENT_VERSION,Object.fromEntries(oxygen.map(i=>[i.key,'ok']))),'ok');
 assert.equal(b1103RevisedGroups().flatMap(([,items])=>items).length,26);
});
test('B1103 pre-update drafts and auditor snapshots preserve all original answers and notes',()=>{
 const keys=tsnuChecklistItems('B1103'),old={unit:'B1103',service:'TSNU',answers:Object.fromEntries(keys.map(k=>[k,'ok'])),notes:{[keys[0]]:'Conservar'},date:'2026-12-07'};
 assert.equal(checklistItems(old).length,31);assert.deepEqual(completeDemo(old).answers,old.answers);assert.deepEqual(completeDemo(old).notes,old.notes);
 const reopened=JSON.parse(JSON.stringify(old));assert.deepEqual(checklistItems(reopened),keys);
 const current={...old,checklistVersion:B1103_CURRENT_VERSION,answers:{}};
 assert.equal(checklistItems(current).length,26);assert.throws(()=>completeDemo(current));
 current.answers=Object.fromEntries(checklistItems(current).map(k=>[k,'ok']));assert.ok(completeDemo(current).completed);
 assert.deepEqual(auditItems('TSNU','B1103').map(i=>i.label),checklistItems(current));
 const audit={type:'TSNU',vehicle:'B1103',catalog:keys.map((label,i)=>({id:String(i),label})),answers:{0:'issue'},notes:{0:'Anterior'}};
 assert.equal(refreshPendingAudit(audit),audit);
});
test('B1103 v2 SQL adds a guarded branch, never rewrites existing rows or other units',()=>{
 const sql=readFileSync(new URL('../sql/b1103-photo-v2.sql',import.meta.url),'utf8');
 const keys=JSON.parse(sql.match(/'(\[.*\])'::jsonb -- B1103_V2_KEYS/)[1].replaceAll("''","'"));
 assert.deepEqual(keys,b1103RevisedGroups().flatMap(([,items])=>items));
 assert.match(sql,/B1103_PROVISIONAL_V1/);assert.match(sql,/B1103_V2_DEFINITION_REVIEW_REQUIRED_NO_CHANGES/);
 assert.doesNotMatch(sql,/(?:delete from|truncate|update public\.(?:warehouse_inventory|tsnu_unit_assignments|device_authorizations))/i);
});
