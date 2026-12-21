import React,{useEffect,useRef,useState} from 'react';
import {VIR_CHECKLIST_VERSION,VIR_ITEMS,VIR_SECTIONS,virPointItems,createVirDraft,setVirItem,validateVirDraft} from './vir-checklist.mjs';
import {svbAssignedGuard} from './svb-guard-window.mjs';
import {VEHICLE_REGISTRY} from './vehicle-registry.mjs';
import {supabase,ensureAnonymousSession} from './supabase';
import {withRequestDeadline,REQUEST_TIMEOUT_MESSAGE} from '../public/checklists/request-deadline.js';
import ChecklistPendingNotice from './ChecklistPendingNotice.jsx';
import VirChecklistMap from './VirChecklistMap.jsx';
import {readChecklistPending,beginChecklistAttempt,failChecklistAttempt,confirmChecklistAttempt,showChecklistPendingDialog,clearChecklistPendingScope} from '../public/checklists/checklist-pending.js';

const DRAFT_PREFIX='cma_vir_checklist_v1:';
const clean=value=>String(value||'').trim();
const vehicleFor=(unit,lot,zone)=>VEHICLE_REGISTRY.find(row=>row.unit===unit&&(!lot||row.lot===lot)&&(!zone||row.zone===zone))?.vehicle||'';
function draftKey(scope){return DRAFT_PREFIX+JSON.stringify([scope.lot,scope.zone,scope.unit,scope.guardCode,scope.vehicle]);}
function snapshot(draft){return JSON.stringify(VIR_ITEMS.map(item=>[item.id,draft.answers?.[item.id]||'',draft.notes?.[item.id]||'']));}
function payload(draft){
 const answers={vir:{}},notes={vir:{}};
 for(const section of VIR_SECTIONS){
  const sectionAnswers=answers.vir[section.title]={},sectionNotes=notes.vir[section.title]={};
  for(const point of section.points)for(const item of virPointItems(point)){
   sectionAnswers[item.label]=draft.answers?.[item.id]||'';
   if(draft.notes?.[item.id])sectionNotes[item.label]=String(draft.notes[item.id]).slice(0,50);
  }
 }
 return {p_id:draft.id,p_guard_code:draft.guardCode,p_vehicle_label:draft.vehicle,p_guard_started_at:draft.guardStartedAt,p_template_version:VIR_CHECKLIST_VERSION,p_answers:answers,p_notes:notes};
}

function submissionMessage(error){
 const text=String(error?.message||error||'');
 const code=String(error?.code||'');
 const reason=`${code} ${text}`;
 if(/DEVICE_NOT_AUTHORIZED/.test(reason))return 'Supabase ha rebutjat l’enviament: aquest mòbil no consta autoritzat per a la unitat. Torna a autoritzar el dispositiu.';
 if(/MOBILE_PROFILE_CONFLICT/.test(reason))return 'Supabase ha rebutjat l’enviament: el mòbil encara té un perfil d’auditor actiu. Cal tancar aquest perfil abans d’enviar el VIR.';
 if(/VIR_VEHICLE_NOT_REGISTERED/.test(reason))return 'Supabase ha rebutjat l’enviament: el vehicle indicat no està registrat per a aquesta unitat i zona.';
 if(/INVALID_VIR_GUARD/.test(reason))return 'Supabase ha rebutjat l’enviament: la guàrdia del VIR no coincideix amb l’horari o la data seleccionats.';
 if(/CHECKLIST_GUARD_EXPIRED/.test(reason))return 'Supabase ha rebutjat l’enviament: el termini d’aquesta guàrdia ja ha vençut.';
 if(/CHECKLIST_GUARD_TOO_EARLY/.test(reason))return 'Supabase ha rebutjat l’enviament: encara és massa aviat per enviar aquesta guàrdia.';
 if(/INCOMPLETE_VIR_CHECKLIST|INVALID_VIR_CATALOG/.test(reason))return 'Supabase ha rebutjat l’enviament: el catàleg VIR del mòbil no coincideix amb el del servidor.';
 if(/VIR_CHECKLIST_ALREADY_SUBMITTED/.test(reason))return 'Supabase ja té un checklist VIR enviat per aquesta guàrdia i vehicle.';
 if(/VIR_SUBMISSION_CONFLICT/.test(reason))return 'Supabase ha detectat un conflicte amb un enviament anterior d’aquest checklist.';
 if(/PGRST202|42883|submit_vir_checklist/.test(reason))return 'El servidor no té disponible la funció de recepció del checklist VIR.';
 if(/CHECKLIST_REQUEST_TIMEOUT/.test(reason))return REQUEST_TIMEOUT_MESSAGE;
 const detail=text&&text!==code?` · ${text.replace(/\s+/g,' ').slice(0,160)}`:'';
 return `El servidor no ha confirmat el checklist (${code||'error no identificat'}${detail}). Les respostes i l’enviament es conserven; reintenta amb cobertura.`;
}

export default function VirUnitChecklist({unit,lot,zone,shift,authorized}){
 const [open,setOpen]=useState(false),[vehicle,setVehicle]=useState(()=>vehicleFor(unit,lot,zone)),[vehicleInput,setVehicleInput]=useState(''),[editingVehicle,setEditingVehicle]=useState(false);
 const [draft,setDraft]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[tick,setTick]=useState(Date.now());
 const sendLock=useRef(false),prompted=useRef('');
 const guard=svbAssignedGuard(shift,new Date(tick));
 const scope=guard&&/^\d{4}$/.test(vehicle)?{lot,zone,unit,vehicle,guardCode:guard.code,guardStartedAt:guard.start}:null;
 const key=scope?draftKey(scope):'';
 const current=draft&&draftKey(draft)===key?draft:null;
 const validation=current?validateVirDraft(current):{valid:false,missing:[]};
 const snap=current?snapshot(current):'';
 const pending=current?readChecklistPending(localStorage,{lot,zone,unit,type:'VIR',guardCode:current.guardCode,vehicle:current.vehicle}):null;
 const sent=Boolean(current?.confirmedAt&&current.sentSnapshot===snap&&!pending);
 useEffect(()=>{const refresh=()=>setTick(Date.now());const timer=setInterval(refresh,15000);window.addEventListener('focus',refresh);document.addEventListener('visibilitychange',refresh);return()=>{clearInterval(timer);window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh);};},[]);
 useEffect(()=>{
  prompted.current='';setError('');setDraft(null);
  if(!key)return;
  try{
   const saved=JSON.parse(localStorage.getItem(key)||'null');
   if(saved&&draftKey(saved)!==key)throw new Error('Borrador no válido');
   const next=saved||{...createVirDraft({unit,lot,zone,startedAt:guard.start}),id:crypto.randomUUID(),vehicle,guardCode:guard.code,guardStartedAt:guard.start};
   localStorage.setItem(key,JSON.stringify(next));setDraft(next);
  }catch{setError('No se puede leer el borrador VIR. No se ha borrado ningún trabajo. Contacta con supervisión.');}
 },[key]);
 function persist(next){try{localStorage.setItem(draftKey(next),JSON.stringify(next));setDraft(next);setError('');return true;}catch{setError('No se ha podido guardar el cambio en este móvil. No cierres la pantalla y avisa a supervisión.');return false;}}
 function update(item,answer,note){if(!current||busy||!authorized||current.confirmedAt)return;persist(setVirItem(current,item.id,answer,note));}
 function assignVehicle(){const value=vehicleInput.replace(/\D/g,'').slice(0,4);if(!/^\d{4}$/.test(value)){setError('Introduce las 4 cifras de la rotulación del vehículo.');return;}setVehicle(value);setEditingVehicle(false);}
 function clearAllLocalVirWork(){
  if(busy||!authorized)return;
  if(!window.confirm('¿Eliminar todos los pendientes VIR guardados en este móvil para esta unidad? Solo afecta a esta unidad, zona y lote; no borra históricos ni datos del servidor.'))return;
  try{
   clearChecklistPendingScope(localStorage,{lot,zone,unit,type:'VIR'});
   const draftKeys=[];
   for(let i=0;i<localStorage.length;i++){
    const storageKey=localStorage.key(i);if(!storageKey?.startsWith(DRAFT_PREFIX))continue;
    try{const row=JSON.parse(localStorage.getItem(storageKey)||'null');if(row?.checklist==='VIR'&&row.lot===lot&&row.zone===zone&&row.unit===unit)draftKeys.push(storageKey);}catch{}
   }
   for(const storageKey of draftKeys)localStorage.removeItem(storageKey);
   setDraft(null);setError('');window.dispatchEvent(new Event('cma:checklist-pending-changed'));
  }catch{setError('No se han podido eliminar los pendientes VIR locales. No se ha borrado ningún dato.');}
 }
 async function submit(){
  if(sendLock.current||!current||!authorized||!validation.valid)return;
  const now=svbAssignedGuard(shift);if(!now||now.code!==current.guardCode||now.start!==current.guardStartedAt){setTick(Date.now());setError('Ha cambiado la guardia. El checklist anterior se conserva y no se enviará como uno nuevo.');return;}
  sendLock.current=true;setBusy(true);setError('');let attempt;
  try{
   const sentDraft={...current,lockedRequest:payload(current)};persist(sentDraft);
   attempt=beginChecklistAttempt(localStorage,{...sentDraft,type:'VIR'});
   await ensureAnonymousSession();
   const result=await withRequestDeadline(signal=>supabase.rpc('submit_vir_checklist',sentDraft.lockedRequest).abortSignal(signal));
   if(result.error)throw result.error;
   if(result.data?.id!==sentDraft.id||result.data.unit!==sentDraft.unit||result.data.lot!==sentDraft.lot||result.data.zone!==sentDraft.zone||result.data.guard_code!==sentDraft.guardCode||result.data.vehicle_label!==sentDraft.vehicle||!Number.isFinite(Date.parse(result.data?.submitted_at)))throw new Error('CHECKLIST_CONFIRMATION_MISSING');
   persist({...sentDraft,confirmedAt:result.data.submitted_at,sentSnapshot:snapshot(sentDraft)});
   confirmChecklistAttempt(localStorage,attempt,result.data.submitted_at);
   setOpen(false);
  }catch(e){try{failChecklistAttempt(localStorage,attempt,e);}catch{} const message=submissionMessage(e);setError(message);showChecklistPendingDialog(message,`${unit} · Vehículo ${current.vehicle} · Guardia ${current.guardCode}`);}
  finally{sendLock.current=false;setBusy(false);}
 }
 function discardCurrentChecklist(){
  if(!current||busy||!authorized||current.confirmedAt)return;
  clearAllLocalVirWork();
 }
 useEffect(()=>{if(!open||!validation.valid||busy||sent||pending||!authorized||!current||prompted.current===snap)return;prompted.current=snap;},[open,validation.valid,busy,sent,pending,authorized,current,snap]);
 return <section className="card" data-checklist-active={open||busy?'true':undefined}>
  <ChecklistPendingNotice lot={lot} zone={zone} unit={unit} type="VIR" onClear={clearAllLocalVirWork}/>
  <button type="button" className="primary full" disabled={busy} onClick={()=>{setTick(Date.now());setOpen(!open);}}>{open?(sent?'Cerrar consulta':'Cerrar checklist'):(sent?'Consultar checklist':'Checklist VIR')}</button>
  {open&&<><h3>Checklist VIR</h3><p>Unidad <strong>{unit}</strong> · Vehículo <strong>{vehicle||'Sin asignar'}</strong></p>
   {(!vehicle||editingVehicle)?<div><label>Rotulación del vehículo<input inputMode="numeric" maxLength={4} value={vehicleInput} disabled={busy} onChange={event=>setVehicleInput(event.target.value)}/></label><button type="button" disabled={busy||!authorized} onClick={assignVehicle}>Guardar vehículo</button></div>:<button type="button" className="secondary" disabled={busy} onClick={()=>{setVehicleInput(vehicle);setEditingVehicle(true);}}>Cambiar vehículo</button>}
   <p>{guard?`Guardia ${guard.code} · ${new Date(guard.start).toLocaleString('es-ES',{timeZone:'Europe/Madrid'})}`:'Comprueba el horario de guardia asignado.'}</p>
   {current&&<><p role="status">{sent?'Checklist enviado y confirmado por el servidor.':pending?'Envío pendiente de confirmar. Las respuestas quedan protegidas para reintentar sin duplicar.':validation.valid?'Todos los materiales revisados. Falta enviar.':'Revisa todos los materiales antes de enviar.'}</p><VirChecklistMap draft={current} update={persist} busy={busy||!authorized||Boolean(current.confirmedAt)}/>{!sent&&<><button type="button" className="primary full" disabled={!validation.valid||busy||!authorized||Boolean(current.confirmedAt)} onClick={submit}>{busy?'Enviando…':current.confirmedAt?'Checklist enviado':'Finalizar y enviar checklist'}</button>{!current.confirmedAt&&<button type="button" className="secondary full" disabled={busy||!authorized} onClick={discardCurrentChecklist}>Descartar este borrador y empezar de nuevo</button>}</>}</>}
  </>}{error&&<p role="alert">{error}</p>}</section>;
}
