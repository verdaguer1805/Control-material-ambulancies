import test from 'node:test';
import assert from 'node:assert/strict';
import {tsnuChecklistPending,tsnuChecklistType,tsnuChecklistLabel,tsnuChecklistItems} from '../src/tsnu-checklist-catalog.mjs';
import {TSNU_UNITS,validateUnitChecklist} from '../src/unit-checklist-config.mjs';
import {auditStartError,auditItems,auditComplete} from '../src/vehicle-audit.mjs';
import {completeDemo,checklistStatus} from '../src/checklist-demo.mjs';
import {CHECKLIST_REFERENCE_TYPES,checklistReferenceSections} from '../src/checklist-reference.mjs';
const lot='Lot 5 · Girona - Alt Maresme';
test('B1103 is a distinct pending template in Figueres, not a Tango fallback',()=>{
 assert.equal(TSNU_UNITS[lot].Figueres.B1103,'Checklist pendiente');
 assert.equal(tsnuChecklistPending(' b1103 '),true);
 assert.equal(tsnuChecklistType('B1103'),'B1103');
 assert.match(tsnuChecklistLabel('B1103'),/Checklist pendiente/);
 assert.deepEqual(tsnuChecklistItems('B1103'),[]);
 assert.ok(CHECKLIST_REFERENCE_TYPES.some(([id])=>id==='B1103'));
 assert.deepEqual(checklistReferenceSections('B1103'),[]);
});
test('pending B1103 cannot start an assignment or audit, or submit an empty checklist',()=>{
 assert.throws(()=>validateUnitChecklist({lot,zone:'Figueres',unit:'B1103',service:'TSNU',warehouse:'Figueres',warehouseId:'chosen'},TSNU_UNITS[lot].Figueres),/Checklist pendiente/);
 assert.match(auditStartError('TSNU','B1103'),/Checklist pendiente/);
 assert.deepEqual(auditItems('TSNU','B1103'),[]);
 assert.equal(auditComplete({vehicle:'B1103',type:'TSNU',catalog:[],answers:{}}),false);
 const draft={unit:'B1103',service:'TSNU',answers:{},date:'2026-12-03',completed:true};
 assert.throws(()=>completeDemo(draft),/Checklist pendiente/);
 assert.notEqual(checklistStatus(draft,new Date('2026-12-03T12:00:00')),'Correcto');
});
test('existing TSNU families remain usable and independent',()=>{
 for(const unit of ['T1731','K1375','KE1401','KB1404','VL051']){
  assert.equal(tsnuChecklistPending(unit),false);
  assert.equal(auditStartError('TSNU',unit),'');
  assert.ok(tsnuChecklistItems(unit).length>0);
 }
});
