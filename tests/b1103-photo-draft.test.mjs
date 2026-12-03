import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {B1103_PHOTO_DRAFT} from '../src/b1103-photo-draft.mjs';
test('all five B1103 original photographs have the user-marked points, uniquely numbered',()=>{
 assert.deepEqual(B1103_PHOTO_DRAFT.map(z=>z.points.length),[2,2,1,8,18]);
 for(const zone of B1103_PHOTO_DRAFT){
  assert.ok(existsSync(new URL(`../public/checklists/b1103/${zone.id}.png`,import.meta.url)));
  assert.deepEqual(zone.points.map(p=>p[0]),zone.points.map((_,i)=>i+1));
  for(const [,x,y] of zone.points)assert.ok(x>0&&x<100&&y>0&&y<100);
  assert.ok(zone.ratio>0);
 }
});
test('B1103 map is read-only by default and delegates operational persistence',()=>{
 const code=readFileSync(new URL('../src/B1103ChecklistReferenceMap.jsx',import.meta.url),'utf8');
 assert.doesNotMatch(code,/supabase|localStorage|fetch\(|\.rpc\(/);
 assert.match(code,/onChange=null/);
 assert.match(code,/onChange&&/);
 assert.match(code,/Checklist provisional/);
 assert.match(code,/Material y cantidades definitivas pendientes/);
 assert.match(code,/aria-modal="true"/);
});
