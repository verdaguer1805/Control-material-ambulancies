import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {SL_ITEMS,newSlDraft,readSlDraft,slDraftKey,slComplete,slPayload} from '../src/sl-checklist.mjs';
import {auditItems,refreshPendingAudit,auditComplete} from '../src/vehicle-audit.mjs';
import {combinedTsuChecklists} from '../src/tsu-checklist-report.mjs';
import {checklistIncidentDetails,checklistReportZoneState} from '../src/checklist-report-format.mjs';
import {unitProfileTransitionIssue} from '../src/mobile-profile-local.mjs';
import {dailyReminderScope,readDailyReminderState,rememberDailyReminderReceipt} from '../public/checklists/checklist-daily-reminder.js';
const storage=()=>{const m=new Map();return {get length(){return m.size;},key:i=>[...m.keys()][i],getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)}};
const scope={lot:'Lot 5',zone:'Figueres',unit:'SL51',vehicle:'9999',guardCode:'071226',guardStartedAt:'2026-12-07T06:00:00.000Z'};
test('SL started snapshot survives reopen and remains isolated across lots, zones, vehicles and guards',()=>{
 const s=storage(),draft=newSlDraft(scope,'same-id');draft.catalog=draft.catalog.slice(0,-1);draft.catalog[0].label='Etiqueta anterior';
 draft.answers[draft.catalog[0].id]='issue';draft.notes[draft.catalog[0].id]='Conservar';
 s.setItem(slDraftKey(scope),JSON.stringify(draft));assert.deepEqual(readSlDraft(s,scope),draft);
 for(const field of ['lot','zone','unit','vehicle','guardCode'])assert.equal(readSlDraft(s,{...scope,[field]:'OTHER'}),null);
 assert.match(unitProfileTransitionIssue(s),/SL comenzado/);
 assert.deepEqual(readSlDraft(s,scope).catalog,draft.catalog);
 const broken='{broken';s.setItem(slDraftKey(scope),broken);assert.throws(()=>readSlDraft(s,scope));assert.equal(s.getItem(slDraftKey(scope)),broken);
});
test('SL payload complete, optional 50-char notes, no truncation and stable identity on retries',()=>{
 const d=newSlDraft(scope,'same-id');assert.throws(()=>slPayload(d));
 for(const i of d.catalog)d.answers[i.id]='ok';assert.ok(slComplete(d));
 const id=d.catalog[0].id;d.notes[id]='Nota oculta';assert.equal(slPayload(d).p_items[0].note,'');
 d.answers[id]='issue';d.notes[id]='x'.repeat(50);assert.equal(slPayload(d).p_items[0].note.length,50);
 const wire=slPayload(d);d.lockedRequest=wire;const s=storage();s.setItem(slDraftKey(d),JSON.stringify(d));assert.deepEqual(readSlDraft(s,scope).lockedRequest,wire);
 d.notes[id]='x'.repeat(51);assert.throws(()=>slPayload(d));assert.equal(d.notes[id].length,51);
});
test('SL auditors share exact unit catalogue and preserve a begun older catalogue',()=>{
 assert.deepEqual(auditItems('Logística'),SL_ITEMS);
 const d={type:'Logística',vehicle:'9999',catalog:SL_ITEMS.slice(0,2),answers:{},notes:{}};
 d.catalog.forEach(i=>d.answers[i.id]='ok');assert.equal(refreshPendingAudit(d),d);assert.ok(auditComplete(d));
});
test('SL report includes received notes and correct type, no false duplicate or fictitious SVB zones',()=>{
 const sl={...scope,unit:'SL51',guard_started_at:scope.guardStartedAt,submitted_at:'2026-12-07T08:00:00Z',items:[{...SL_ITEMS[0],status:'issue',note:'Falta 1'}]};
 const rows=combinedTsuChecklists([],[],['SL51','SL50'],'2026-12-07','2026-12-07',[sl]);
 assert.equal(rows.length,2);assert.equal(rows[0].checklist_type,'SL · Logística');
 assert.equal(checklistReportZoneState(rows[0],'left',false),'—');assert.equal(rows[1].submitted_at,null);
 assert.match(checklistIncidentDetails(rows)[0].material,/Falta 1/);
 assert.deepEqual(combinedTsuChecklists([],[],['SL51'],'2026-12-06','2026-12-06'),[]);
});
test('SQL catalogue exactly matches unit and auditor items; migration does not rewrite stock or existing checklists',()=>{
 const sql=readFileSync(new URL('../sql/sl-checklist-v1.sql',import.meta.url),'utf8');
 const json=sql.match(/ select '(\[.*\])'::jsonb;/)[1].replaceAll("''","'");assert.deepEqual(JSON.parse(json),SL_ITEMS);
 assert.doesNotMatch(sql,/(?:update|delete from|insert into|truncate)\s+public\.(?:warehouse_inventory|svb_checklist_submissions|bp_checklist_submissions|tsnu_shift_sessions|device_authorizations)/i);
 assert.match(sql,/for share of a/);assert.match(sql,/pg_advisory_xact_lock/);assert.match(sql,/SL_SUBMISSION_CONFLICT/);
});
test('SL reminder uses only confirmed receipt; TSNU remains excluded and no RPCs added',()=>{
 const s=storage(),config={...scope,service:'TSU',checklist:'Logística',shift:'07:00'};
 const reminder=dailyReminderScope(config,new Date('2026-12-07T10:00:00Z'));assert.equal(reminder.type,'SL');
 assert.equal(readDailyReminderState(s,reminder),'unconfirmed');
 rememberDailyReminderReceipt(s,reminder,'2026-12-07T10:01:00Z');assert.equal(readDailyReminderState(s,reminder),'confirmed');
 assert.equal(dailyReminderScope({...config,service:'TSNU'},new Date('2026-12-07T10:00:00Z')),null);
});
