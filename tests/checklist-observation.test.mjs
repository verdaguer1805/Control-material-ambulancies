import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {canEditChecklistNote,checklistIssueNotes,withChecklistNote} from '../src/checklist-observation.mjs';
import {rpcForTsnuOperation,queueTsnuOperation,readTsnuOutbox,syncTsnuOutbox} from '../src/tsnu-outbox.mjs';
test('new notes capped at 50; old longer notes readable and editable without automatic truncation',()=>{
 assert.ok(canEditChecklistNote('','á'.repeat(50)));assert.ok(!canEditChecklistNote('','x'.repeat(51)));
 assert.ok(canEditChecklistNote('x'.repeat(200),'x'.repeat(199)));assert.ok(!canEditChecklistNote('x'.repeat(200),'x'.repeat(201)));
 const old={answers:{a:'issue'},notes:{a:'x'.repeat(200)}};
 assert.equal(checklistIssueNotes(old).a.length,200);assert.equal(old.notes.a.length,200);
 assert.equal(withChecklistNote('Gasas',{a:'Falta'},'a'),'Gasas — Falta');
});
test('old queued TSNU sends unchanged; noted sends and offline retries retain notes and same shift',async()=>{
 const m=new Map(),storage={getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)};
 const old={type:'checklist',shiftId:'same',answers:{Gasas:'issue'}};
 assert.deepEqual(rpcForTsnuOperation(old),['submit_tsnu_checklist',{p_shift_id:'same',p_answers:{Gasas:'issue'}}]);
 const op={...old,localId:'fixed',notes:{Gasas:'Faltan 2'}};queueTsnuOperation(storage,op);queueTsnuOperation(storage,op);
 assert.equal(readTsnuOutbox(storage).length,1);
 await syncTsnuOutbox(storage,async()=>{throw new TypeError('Failed to fetch')});
 const queued=readTsnuOutbox(storage)[0];assert.deepEqual(queued.notes,op.notes);assert.equal(queued.shiftId,'same');
 const [rpc,args]=rpcForTsnuOperation(queued);assert.equal(rpc,'submit_tsnu_checklist_with_notes');assert.deepEqual(args.p_notes,op.notes);
 await syncTsnuOutbox(storage,async()=>{});assert.equal(readTsnuOutbox(storage).length,0);
});
test('every React checklist uses common field; B1103 read-only remains read-only',()=>{
 for(const name of ['VehicleAuditMap','BpChecklistMap','SlChecklistReview','VehicleAudit','ChecklistDemo','B1103ChecklistReferenceMap']){
  const source=readFileSync(new URL(`../src/${name}.jsx`,import.meta.url),'utf8');assert.match(source,/ChecklistObservation/);assert.doesNotMatch(source,/maxLength=\{1000\}/);
 }
});
