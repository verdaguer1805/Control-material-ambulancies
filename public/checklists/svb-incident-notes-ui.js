import {SVB_NOTE_LIMIT,svbNoteId,readSvbNotes,writeSvbNote} from './svb-incident-notes.js?v=324';

import {checklistItemDisplayName} from './checklist-item-display.js?v=324';
const unsaved = new Map();
if (typeof window !== 'undefined') window.addEventListener('beforeunload',event=>{
  if (unsaved.size) { event.preventDefault(); event.returnValue=''; }
});

export function appendSvbIncidentNote(row,{storage,context,vehicle,zone,section,item,status}) {
  if (status !== 'issue') return;
  const label=document.createElement('label'),input=document.createElement('input'),counter=document.createElement('small'),warning=document.createElement('strong');
  label.className='svb-incident-note';
  label.style.cssText='grid-column:1/-1;display:grid;gap:6px;margin:6px 0;font-size:14px';
  label.append(document.createTextNode('Observaciones (opcional)'));
  input.type='text';input.maxLength=SVB_NOTE_LIMIT;input.placeholder='Ej.: Faltan 2 unidades';
  input.setAttribute('aria-label',`Observaciones: ${checklistItemDisplayName(item)}`);
  input.style.cssText='width:100%;box-sizing:border-box;padding:10px;border:1px solid #9aa6ac;border-radius:8px;font-size:16px;color:#20262a;background:white';
  counter.style.cssText='text-align:right;color:#56636a';
  warning.style.cssText='color:#a11616';warning.setAttribute('role','alert');
  const id=JSON.stringify([context.lot,context.zone,context.unit,context.guardCode,vehicle,zone,String(section),item]);
  try { input.value=unsaved.get(id) ?? readSvbNotes(storage,context,vehicle)[svbNoteId(zone,section,item)] ?? ''; }
  catch { input.disabled=true;warning.textContent='No se pueden leer las observaciones. No borres los datos; avisa a supervisión.'; }
  function count(){counter.textContent=`${input.value.length}/${SVB_NOTE_LIMIT}`;}
  function save(){
    // Also enforce the limit for keyboard/paste implementations that bypass maxlength.
    if(input.value.length>SVB_NOTE_LIMIT)input.value=input.value.slice(0,SVB_NOTE_LIMIT).replace(/[\uD800-\uDBFF]$/,'');
    count();
    try { writeSvbNote(storage,context,vehicle,zone,section,item,input.value);unsaved.delete(id);warning.textContent=''; }
    catch { unsaved.set(id,input.value);warning.textContent='Observación sin guardar. No cierres: copia el texto y avisa a supervisión.'; }
  }
  input.addEventListener('input',save);input.addEventListener('change',save);
  count();label.append(input,counter,warning);row.append(label);
}




