import {withMissingChecklists} from './checklist-report-format.mjs';
import {isBpUnit, BP_ZONES} from './bp-operational.mjs';
import {isSlUnit} from './sl-checklist.mjs';
import {isVirUnit} from './unit-checklist-config.mjs';
import {svbNoteId} from '../public/checklists/svb-incident-notes.js';

// Normalize received BP snapshots into the same report shape as SVB.
// Keep the received labels and notes, not today's catalogue contents.
export function combinedTsuChecklists(svb, bp, roster, from, to, sl=[], vir=[]) {
  const normalized = bp.map(record => {
    const answers = {};
    for (const item of record.items || []) {
      const parts = String(item.section || '').split(' · ');
      const title = parts.shift() || 'BP';
      const zone = BP_ZONES.find(z => z.title === title)?.id || title;
      const section = parts.join(' · ') || 'Material';
      const label = item.label + (item.note ? ` — ${item.note}` : '');
      ((answers[zone] ||= {})[section] ||= {})[label] = item.status;
    }
    return {...record, answers, checklist_type:'BP · Polivalente'};
  });
  const slNormalized=sl.map(record=>{
    const answers={};
    for(const item of record.items||[]){
      const label=item.label+(item.note?` — ${item.note}`:'');
      ((answers['SL · Logística']||={})[item.section||'Material']||={})[label]=item.status;
    }
    return {...record,answers,checklist_type:'SL · Logística'};
  });
  const virNormalized=vir.map(record=>{
    const answers={vir:{},_notes:{}};
    const source=record.answers?.vir || record.answers || {};
    const noteSource=record.notes?.vir || record.notes || {};
    for(const [section,items] of Object.entries(source)) {
      if(section.startsWith('_')) continue;
      const target=(answers.vir[section] ||= {});
      if(items && typeof items==='object' && !Array.isArray(items)) {
        for(const [label,value] of Object.entries(items)) {
          target[label]=value;
          const note=noteSource?.[section]?.[label] || noteSource?.[label];
          if(note) answers._notes[svbNoteId('vir',section,label)]=String(note).slice(0,50);
        }
      }
    }
    return {...record,answers,checklist_type:'VIR'};
  });
  const units = (roster || []).map(entry => {
    const row = typeof entry === 'string' ? {unit:entry} : entry;
    if(isSlUnit(row.unit))return {...row,first_date:row.first_date>'2026-12-07'?row.first_date:'2026-12-07'};
    if(isVirUnit(row.unit))return {...row,checklist_type:'VIR'};
    return isBpUnit(row.unit)
      ? {...row, first_date:row.first_date > '2026-11-14' ? row.first_date : '2026-11-14'}
      : row;
  });
  return withMissingChecklists([...svb, ...normalized,...slNormalized,...virNormalized], units, from, to);
}
