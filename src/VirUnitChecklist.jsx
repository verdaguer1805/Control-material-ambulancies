import React,{useEffect,useMemo,useRef,useState} from 'react';
import {VIR_CHECKLIST_VERSION,VIR_ITEMS,VIR_SECTIONS,virPointItems,createVirDraft,setVirItem,validateVirDraft} from './vir-checklist.mjs';
import {svbAssignedGuard} from './svb-guard-window.mjs';
import {VEHICLE_REGISTRY} from './vehicle-registry.mjs';
import {supabase} from './supabase';
import {withRequestDeadline,REQUEST_TIMEOUT_MESSAGE} from '../public/checklists/request-deadline.js';
import ChecklistPendingNotice from './ChecklistPendingNotice.jsx';
import {readChecklistPending,beginChecklistAttempt,failChecklistAttempt,confirmChecklistAttempt,checklistPendingText,checklistPendingLabel,showChecklistPendingDialog} from '../public/checklists/checklist-pending.js';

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

export default function VirUnitChecklist({unit,lot,zone,shift,authorized}){
 const [open,setOpen]=useState(false),[openSections,setOpenSections]=useState(new Set()),[vehicle,setVehicle]=useState(()=>vehicleFor(unit,lot,zone)),[vehicleInput,setVehicleInput]=useState(''),[editingVehicle,setEditingVehicle]=useState(false);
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
 async function submit(){
  if(sendLock.current||!current||!authorized||!validation.valid)return;
  const now=svbAssignedGuard(shift);if(!now||now.code!==current.guardCode||now.start!==current.guardStartedAt){setTick(Date.now());setError('Ha cambiado la guardia. El checklist anterior se conserva y no se enviará como uno nuevo.');return;}
  sendLock.current=true;setBusy(true);setError('');let attempt;
  try{
   const sentDraft={...current,lockedRequest:payload(current)};persist(sentDraft);
   attempt=beginChecklistAttempt(localStorage,{...sentDraft,type:'VIR'});
   const result=await withRequestDeadline(signal=>supabase.rpc('submit_vir_checklist',sentDraft.lockedRequest).abortSignal(signal));
   if(result.error)throw result.error;
   if(result.data?.id!==sentDraft.id||result.data.unit!==sentDraft.unit||result.data.lot!==sentDraft.lot||result.data.zone!==sentDraft.zone||result.data.guard_code!==sentDraft.guardCode||result.data.vehicle_label!==sentDraft.vehicle||!Number.isFinite(Date.parse(result.data?.submitted_at)))throw new Error('CHECKLIST_CONFIRMATION_MISSING');
   persist({...sentDraft,confirmedAt:result.data.submitted_at,sentSnapshot:snapshot(sentDraft)});
   confirmChecklistAttempt(localStorage,attempt,result.data.submitted_at);
  }catch(e){try{failChecklistAttempt(localStorage,attempt,e);}catch{} const message=/CHECKLIST_REQUEST_TIMEOUT/.test(e.message||'')?REQUEST_TIMEOUT_MESSAGE:'El servidor no ha confirmado el checklist. Las respuestas y el envío se conservan. Con cobertura, pulsa Reintentar envío. No borres los datos de la aplicación.';setError(message);showChecklistPendingDialog(message,`${unit} · Vehículo ${current.vehicle} · Guardia ${current.guardCode}`);}
  finally{sendLock.current=false;setBusy(false);}
 }
 useEffect(()=>{if(!open||!validation.valid||busy||sent||pending||!authorized||!current||prompted.current===snap)return;prompted.current=snap;},[open,validation.valid,busy,sent,pending,authorized,current,snap]);
 const sectionCards=useMemo(()=>VIR_SECTIONS.map(section=><details key={section.id} className="card vir-section" open={openSections.has(section.id)} onToggle={event=>{const isOpen=event.currentTarget.open;setOpenSections(previous=>{const next=new Set(previous);if(isOpen)next.add(section.id);else next.delete(section.id);return next;});}}>
  <summary>{section.title}</summary>
  {section.image&&<img src={section.image} alt={`Referencia ${section.title}`} style={{width:'100%',maxHeight:360,objectFit:'contain',borderRadius:12,background:'#f4f6f8'}}/>}
  {section.points.map(point=>{
    const renderItem=item=>{const answer=current?.answers?.[item.id]||'';return <div key={item.id} className="vir-item"><div className="vir-item-label"><strong>{item.label}</strong></div><div className="toolbar"><button type="button" className={answer==='ok'?'primary':''} disabled={busy||!authorized||Boolean(current?.confirmedAt)} onClick={()=>update(item,'ok',current?.notes?.[item.id]||'')}>Correcto</button><button type="button" className={answer==='issue'?'danger':''} disabled={busy||!authorized||Boolean(current?.confirmedAt)} onClick={()=>update(item,'issue',current?.notes?.[item.id]||'')}>Incidencia</button></div>{answer==='issue'&&<label>Observaciones (máx. 50 caracteres)<input maxLength={50} value={current?.notes?.[item.id]||''} disabled={busy||!authorized||Boolean(current?.confirmedAt)} onChange={event=>update(item,'issue',event.target.value)}/></label>}<span className={`status-dot ${answer||'pending'}`} aria-label={answer==='ok'?'Correcto':answer==='issue'?'Incidencia':'Pendiente'} /></div>};
    return <div key={point.id} className="vir-point">{point.number!=null&&<h4>Compartimento {point.number}</h4>}{point.materials.map(item=><React.Fragment key={item.id}>{renderItem(item)}{item.subgroups?.length>0&&<div className="vir-material-subgroups">{item.subgroups.map(group=><div key={group.id} className="vir-subgroup-block"><h5 className="vir-subgroup">{group.title}</h5>{group.materials.map(renderItem)}</div>)}</div>}</React.Fragment>)}</div>;
  })}
 </details>),[current,openSections,busy,authorized]);
 return <section className="card" data-checklist-active={open||busy?'true':undefined}>
  <ChecklistPendingNotice lot={lot} zone={zone} unit={unit} type="VIR"/>
  <button type="button" className="primary full" disabled={busy} onClick={()=>{setTick(Date.now());setOpen(!open);}}>{open?'Cerrar checklist':'Checklist VIR'}</button>
  {open&&<><h3>Checklist VIR</h3><p>Unidad <strong>{unit}</strong> · Vehículo <strong>{vehicle||'Sin asignar'}</strong></p>
   {(!vehicle||editingVehicle)?<div><label>Rotulación del vehículo<input inputMode="numeric" maxLength={4} value={vehicleInput} disabled={busy} onChange={event=>setVehicleInput(event.target.value)}/></label><button type="button" disabled={busy||!authorized} onClick={assignVehicle}>Guardar vehículo</button></div>:<button type="button" className="secondary" disabled={busy} onClick={()=>{setVehicleInput(vehicle);setEditingVehicle(true);}}>Cambiar vehículo</button>}
   <p>{guard?`Guardia ${guard.code} · ${new Date(guard.start).toLocaleString('es-ES',{timeZone:'Europe/Madrid'})}`:'Comprueba el horario de guardia asignado.'}</p>
   {current&&<><p role="status">{sent?'Checklist enviado y confirmado por el servidor.':pending?'Envío pendiente de confirmar. Las respuestas quedan protegidas para reintentar sin duplicar.':validation.valid?'Todos los materiales revisados. Falta enviar.':'Revisa todos los materiales antes de enviar.'}</p>{sectionCards}<button type="button" className="primary full" disabled={!validation.valid||busy||!authorized||Boolean(current.confirmedAt)} onClick={submit}>{busy?'Enviando…':sent?'✓ Checklist enviado':current.confirmedAt?'Checklist enviado':'Finalizar y enviar checklist'}</button></>}
  </>}{error&&<p role="alert">{error}</p>}</section>;
}
