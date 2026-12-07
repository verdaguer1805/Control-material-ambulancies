import React,{useEffect,useRef,useState} from 'react';
import SlChecklistReview from './SlChecklistReview.jsx';
import {newSlDraft,readSlDraft,slDraftKey,slComplete,slPayload,slSnapshot} from './sl-checklist.mjs';
import {svbAssignedGuard} from './svb-guard-window.mjs';
import {readSvbVehicleAssignment,writeSvbVehicleAssignment} from './svb-vehicle-assignment.mjs';
import {withRequestDeadline} from '../public/checklists/request-deadline.js';
import ChecklistPendingNotice from './ChecklistPendingNotice.jsx';
import {beginChecklistAttempt,failChecklistAttempt,confirmChecklistAttempt,showChecklistPendingDialog} from '../public/checklists/checklist-pending.js';

const sendSl=async(payload,signal)=>{const {supabase}=await import('./supabase');if(signal.aborted)throw new Error('CHECKLIST_REQUEST_TIMEOUT');return supabase.rpc('submit_sl_checklist',payload).abortSignal(signal);};
export default function SlUnitChecklist({unit,lot,zone,shift,authorized,sendChecklist=sendSl}) {
 const [open,setOpen]=useState(false),[vehicle,setVehicle]=useState(()=>readSvbVehicleAssignment(localStorage,unit));
 const [input,setInput]=useState(''),[editing,setEditing]=useState(false),[draft,setDraft]=useState(null);
 const [error,setError]=useState(''),[busy,setBusy]=useState(false),[tick,setTick]=useState(Date.now());
 const sendLock=useRef(false),activeKey=useRef('');
 const guard=svbAssignedGuard(shift,new Date(tick));
 const scope=guard&&/^\d{4}$/.test(vehicle)?{lot,zone,unit,vehicle,guardCode:guard.code,guardStartedAt:guard.start}:null;
 const key=scope?slDraftKey(scope):'';activeKey.current=key;
 useEffect(()=>{const refresh=()=>setTick(Date.now());const timer=setInterval(refresh,15000);window.addEventListener('focus',refresh);document.addEventListener('visibilitychange',refresh);return()=>{clearInterval(timer);window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh);};},[]);
 useEffect(()=>{
  setDraft(null);setError('');if(!scope)return;
  try {const saved=readSlDraft(localStorage,scope);const next=saved||newSlDraft(scope,crypto.randomUUID());
   if(!saved)localStorage.setItem(key,JSON.stringify(next));setDraft(next);
  }catch{setError('No se puede leer o guardar el checklist SL. No se ha borrado ningún trabajo. Contacta con supervisión.');}
 },[key]);
 const current=draft&&slDraftKey(draft)===key?draft:null;
 function persist(next){localStorage.setItem(slDraftKey(next),JSON.stringify(next));if(activeKey.current===slDraftKey(next))setDraft(next);}
 function update(next){if(!authorized||busy||!current||current.lockedRequest||current.confirmedAt)return;
  try{persist(next);setError('');}catch{setError('No se ha podido guardar el cambio. No cierres la pantalla; avisa a supervisión.');}}
 async function submit(){
  if(sendLock.current||!authorized||!current||current.confirmedAt)return;
  const now=svbAssignedGuard(shift);if(!now||now.code!==current.guardCode||now.start!==current.guardStartedAt){setTick(Date.now());setError('Ha cambiado la guardia. El checklist anterior se conserva y no se enviará como uno nuevo.');return;}
  sendLock.current=true;setBusy(true);setError('');let attempt;
  try{
   // Freeze the exact first request before HTTP. An uncertain reply can only retry it.
   const payload=current.lockedRequest||slPayload(current),sent={...current,lockedRequest:payload};persist(sent);
   attempt=beginChecklistAttempt(localStorage,{...sent,type:'SL'});
   const result=await withRequestDeadline(signal=>sendChecklist(payload,signal));
   if(result.error)throw result.error;
   if(result.data?.id!==sent.id||result.data.unit!==sent.unit||result.data.lot!==sent.lot||result.data.zone!==sent.zone||result.data.guard_code!==sent.guardCode||result.data.vehicle_label!==sent.vehicle||!Number.isFinite(Date.parse(result.data?.submitted_at)))throw new Error('CHECKLIST_CONFIRMATION_MISSING');
   persist({...sent,confirmedAt:result.data.submitted_at,sentSnapshot:slSnapshot(sent)});
   confirmChecklistAttempt(localStorage,attempt,result.data.submitted_at);
  }catch(e){try{failChecklistAttempt(localStorage,attempt,e);}catch{}
   const message='El servidor no ha confirmado el checklist. Las respuestas y el envío se conservan. Con cobertura, pulsa Reintentar envío. No borres los datos de la aplicación.';
   setError(message);showChecklistPendingDialog(message,`${unit} · Vehículo ${current.vehicle} · Guardia ${current.guardCode}`);
  }finally{sendLock.current=false;setBusy(false);}
 }
 function assign(){const value=input.trim();if(!/^\d{4}$/.test(value)){setError('Introduce las 4 cifras del vehículo.');return;}
  try{if(!writeSvbVehicleAssignment(localStorage,unit,value))throw new Error();setVehicle(value);setEditing(false);}catch{setError('No se ha podido guardar el vehículo.');}}
 return <section className="card" data-checklist-active={open||busy?'true':undefined}>
  <ChecklistPendingNotice lot={lot} zone={zone} unit={unit} type="SL"/>
  <button type="button" className="primary full" disabled={busy} onClick={()=>{setTick(Date.now());setOpen(!open);}}>{open?'Guardar y cerrar checklist':'Checklist SL · Logística'}</button>
  {open&&<><h3>SL · Soporte logístico sanitario</h3><p>Unidad <strong>{unit}</strong> · Vehículo <strong>{vehicle||'Sin asignar'}</strong></p>
   {(!vehicle||editing)?<div><label>Vehículo<input inputMode="numeric" maxLength={4} value={input} disabled={busy} onChange={e=>setInput(e.target.value)}/></label><button type="button" disabled={busy||!authorized} onClick={assign}>Asignar vehículo</button></div>:<button type="button" className="secondary" disabled={busy} onClick={()=>{setInput(vehicle);setEditing(true);}}>Cambiar vehículo</button>}
   <p>{guard?`Guardia ${guard.code} · ${new Date(guard.start).toLocaleString('es-ES',{timeZone:'Europe/Madrid'})}`:'Comprueba el horario de guardia asignado.'}</p>
   {current&&<><p role="status">{current.confirmedAt?'Checklist enviado y confirmado por el servidor.':current.lockedRequest?'Envío pendiente de confirmar. Las respuestas quedan protegidas para reintentar sin duplicar.':'Puedes cerrar y continuar después. Revisa todos los materiales antes de enviar.'}</p>
    <SlChecklistReview draft={current} update={update} disabled={busy||!authorized||!!current.lockedRequest||!!current.confirmedAt}/>
    <button type="button" className="primary full" disabled={busy||!authorized||!slComplete(current)||!!current.confirmedAt} onClick={submit}>{busy?'Enviando…':current.confirmedAt?'✓ Checklist enviado':current.lockedRequest?'Reintentar envío':'Finalizar y enviar checklist'}</button></>}
  </>}{error&&<p role="alert">{error}</p>}
 </section>;
}
