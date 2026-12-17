import test from 'node:test';
import assert from 'node:assert/strict';
import {tsnuChecklistType,tsnuChecklistLabel,tsnuChecklistItems} from '../src/tsnu-checklist-catalog.mjs';
import {isB1103Checklist,b1103PointKey} from '../src/b1103-provisional.mjs';
import {B1103_PHOTO_DRAFT} from '../src/b1103-photo-draft.mjs';
import {B1103_CURRENT_VERSION} from '../src/b1103-revised.mjs';
import {TSNU_UNITS,validateUnitChecklist,tsnuWarehouse} from '../src/unit-checklist-config.mjs';
import {auditStartError,auditItems,auditComplete,refreshPendingAudit} from '../src/vehicle-audit.mjs';
import {completeDemo,checklistStatus} from '../src/checklist-demo.mjs';
import {CHECKLIST_REFERENCE_TYPES,checklistReferenceSections} from '../src/checklist-reference.mjs';
import {saveTsnuShift,readTsnuShift,queueTsnuOperation,readTsnuOutbox,syncTsnuOutbox,rpcForTsnuOperation} from '../src/tsnu-outbox.mjs';
import {filterReportUnits} from '../src/report-unit-visibility.mjs';
const lot='Lot 5 · Girona - Alt Maresme';
const items=tsnuChecklistItems('B1103');
const answers=Object.fromEntries(items.map(key=>[key,'ok']));
const storage=()=>{const data=new Map();return {getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};};

test('B1103 has exactly one provisional item at each of its 31 photo points',()=>{
 assert.equal(TSNU_UNITS[lot].Figueres.B1103,'TSNU');
 assert.equal(isB1103Checklist(' b1103 '),true);
 assert.equal(tsnuChecklistType('B1103'),'B1103');
 assert.match(tsnuChecklistLabel('B1103'),/provisional/);
 assert.equal(items.length,31);assert.equal(new Set(items).size,31);
 assert.deepEqual(items,B1103_PHOTO_DRAFT.flatMap(z=>z.points.map(([id])=>b1103PointKey(z,id))));
 assert.ok(items.every(item=>item.endsWith('Pendiente · 1 unidad')));
 assert.ok(CHECKLIST_REFERENCE_TYPES.some(([id])=>id==='B1103'));
 assert.equal(checklistReferenceSections('B1103').length,25);
});
test('assignment requires correct lot/zone and warehouse, B1103 can start',()=>{
 const input={lot,zone:'Figueres',unit:'B1103',service:'TSNU',warehouse:'Figueres',warehouseId:'lot5_figueres_central'};
 assert.equal(validateUnitChecklist(input,TSNU_UNITS[lot].Figueres).checklist,'TSNU');
 assert.equal(tsnuWarehouse('B1103',lot,'Figueres'),'Figueres');
 assert.throws(()=>validateUnitChecklist({...input,warehouseId:''},TSNU_UNITS[lot].Figueres),/almacén/);
 assert.throws(()=>validateUnitChecklist({...input,zone:'Olot'},TSNU_UNITS[lot].Olot),/zona/);
 assert.equal(auditStartError('TSNU','B1103'),'');
 assert.notEqual(auditStartError('TSNU','B1104'),'');
});
test('unit and auditors share every provisional point; incomplete cannot be sent',()=>{
 const catalog=auditItems('TSNU','B1103');
 assert.deepEqual(catalog.map(i=>i.label),tsnuChecklistItems('B1103',B1103_CURRENT_VERSION));
 const draft={unit:'B1103',service:'TSNU',answers:{},date:'2026-12-03',completed:false};
 assert.throws(()=>completeDemo(draft),/Revisa todos/);
 assert.notEqual(checklistStatus(draft,new Date('2026-12-03T12:00:00')),'Correcto');
 const complete=completeDemo({...draft,answers});assert.equal(checklistStatus(complete),'Correcto');
 const missing={...answers};delete missing[items[0]];
 assert.throws(()=>completeDemo({...draft,answers:missing}),/Revisa todos/);
 const audit={vehicle:'B1103',type:'TSNU',catalog,answers:Object.fromEntries(catalog.map(i=>[i.id,'ok']))};
 assert.equal(auditComplete(audit),true);assert.equal(refreshPendingAudit(audit),audit);
});
test('B1103 progress survives closing/reopening and offline retry retains consumption id',async()=>{
 const s=storage(),draft={unit:'B1103',lot,sessionId:'shift',answers:{[items[0]]:'ok'}};
 saveTsnuShift(s,draft);assert.deepEqual(readTsnuShift(s,'B1103',lot),draft);
 assert.equal(readTsnuShift(s,'B1103','other lot'),null);
 const op={localId:'withdrawal:one',operationId:'one',type:'withdrawal',shiftId:'shift',materials:{Gasas:2}};
 queueTsnuOperation(s,op);queueTsnuOperation(s,op);
 await syncTsnuOutbox(s,async()=>{throw new Error('Failed to fetch');});
 assert.equal(readTsnuOutbox(s).length,1);
 assert.equal(rpcForTsnuOperation(readTsnuOutbox(s)[0])[1].p_operation_id,'one');
 await syncTsnuOutbox(s,async()=>{});assert.equal(readTsnuOutbox(s).length,0);
});
test('Figueres reports keep B1103 shifts, withdrawals and VIR roster without temporary exclusions',()=>{
 const data={tsnu:{shifts:[{unit:'B1103',checklist_answers:answers}],withdrawals:[{unit:'B1103',materials:{Gasas:2}}],roster:[{unit:'B1103'}]},svbRoster:[{unit:'G216'}]};
 const result=filterReportUnits(data,lot,'Figueres');
 assert.deepEqual(result.tsnu,data.tsnu);assert.deepEqual(result.svbRoster,data.svbRoster);
});
test('existing TSNU families remain usable and independent',()=>{
 for(const unit of ['T1731','K1375','KE1401','KB1404','VL051']){
  assert.equal(isB1103Checklist(unit),false);assert.equal(auditStartError('TSNU',unit),'');
  assert.ok(tsnuChecklistItems(unit).length>0);
  assert.ok(!tsnuChecklistItems(unit).some(i=>i.startsWith('B1103')));
 }
});
