import React from 'react';
import {checklistItemDisplayName} from '../public/checklists/checklist-item-display.js';
import {CHECKLIST_NOTE_LIMIT,canEditChecklistNote} from './checklist-observation.mjs';
// Old saved notes are displayed verbatim, not truncated by a new UI limit.
export default function ChecklistObservation({label,value='',onChange,disabled=false}){
 return <label className="audit-note checklist-observation" style={{gridColumn:'1/-1',display:'grid',gap:6,margin:'6px 0',fontSize:14}}>
  Observaciones (opcional)
  <input aria-label={`Observaciones: ${checklistItemDisplayName(label)}`} placeholder="Ej.: Faltan 2 unidades"
   maxLength={Math.max(CHECKLIST_NOTE_LIMIT,value.length)} disabled={disabled} value={value}
   style={{width:'100%',boxSizing:'border-box',minHeight:42,padding:10,border:'1px solid #9aa6ac',borderRadius:8,fontSize:16}}
   onChange={event=>{if(canEditChecklistNote(value,event.target.value))onChange(event.target.value);}}/>
  <small style={{textAlign:'right'}}>{value.length}/{CHECKLIST_NOTE_LIMIT}{value.length>CHECKLIST_NOTE_LIMIT?' · Nota anterior conservada':''}</small>
 </label>;
}
