import {checklistFingerprint} from '../public/checklists/checklist-send-reminder.js';
import {svbNotesForAnswers} from '../public/checklists/svb-incident-notes.js';

const unreadable='No se han podido comprobar los trabajos guardados. No se ha cambiado el perfil ni borrado datos.';
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const nonempty=value=>object(value)&&Object.keys(value).length>0;
const serverUnitLabel=unit=>String(unit||'').replace(/^SUPERVISOR_(.+)$/i,(_,zone)=>`Material Supervisor · ${zone.charAt(0).toUpperCase()+zone.slice(1).toLowerCase()}`);
const read=(storage,key,fallback=null)=>{
 const raw=storage.getItem(key);return raw===null?fallback:JSON.parse(raw);
};
const qty=value=>Object.entries(value||{}).filter(([,n])=>Number(n)!==0).sort(([a],[b])=>a.localeCompare(b));
export function unsentSelectedMaterials(selected={},confirmed={}){
 return JSON.stringify(qty(selected))!==JSON.stringify(qty(confirmed));
}

// Read-only gate: a role change must never strand an outbox or a started review.
// Auditor work is deliberately excluded: same-assignment recovery retains it.
export function unitProfileTransitionIssue(storage,{selected=false}={}){
 try{
  if(selected)return 'Envía primero el material seleccionado antes de cambiar de perfil.';
  const records=read(storage,'cma_records',[]);
  if(!Array.isArray(records))return unreadable;
  if(records.some(row=>!object(row)||!row.synced))return 'Sincroniza primero los consumos pendientes antes de cambiar de perfil.';
  const audits=read(storage,'cma_supervisor_vehicle_audits_v1',[]);
  if(!Array.isArray(audits))return unreadable;
  if(audits.some(row=>!object(row)||(!row.confirmedAt&&!String(row.supervisor||'').startsWith('Auditor ·'))))
   return 'Termina y envía primero la auditoría de supervisión pendiente.';
  const shifts=read(storage,'cma_tsnu_outbox_v1',[]);
  if(!Array.isArray(shifts))return unreadable;
  if(shifts.length)return 'Sincroniza primero los registros TSNU pendientes.';
  const shift=read(storage,'cma_tsnu_active_shift_v1');
  if(shift!==null&&!object(shift))return unreadable;
  if(shift&&!shift.endedAt)return 'Finaliza y confirma primero la guardia TSNU. No se cerrará automáticamente por cambiar de perfil.';
  const svb=new Map(),svbNoteScopes=[];
  for(let i=0;i<storage.length;i++){
   const key=storage.key(i);if(!key)continue;
   if(key.startsWith('cma_svb_incident_notes_v1:')){
    const parts=JSON.parse(key.slice('cma_svb_incident_notes_v1:'.length));
    if(!Array.isArray(parts)||parts.length!==5)return unreadable;
    svbNoteScopes.push(parts);
   }
   if(key.startsWith('cma_checklist_pending_v1:'))return 'Hay un envío de checklist sin confirmar. Resuélvelo antes de cambiar de perfil; las respuestas siguen guardadas.';
   if(key.startsWith('cma_supervisor_unsent_v1:')){
    const value=read(storage,key);if(!object(value))return unreadable;
    if(Object.values(value).some(Number))return 'Envía primero el material de supervisión pendiente.';
   }
   if(key.startsWith('cma_unit_operability_v1:')){
    const value=read(storage,key);if(!object(value)||!Array.isArray(value.pending))return unreadable;
    if(value.pending.length)return 'Confirma primero las comunicaciones de inoperatividad pendientes.';
    if(value.confirmed?.active)return 'Esta unidad tiene una inoperatividad abierta. Mantén su perfil hasta resolverla.';
   }
   if(key.startsWith('cma_sl_review_v1:')){
    const value=read(storage,key);if(!object(value)||!object(value.answers))return unreadable;
    if((nonempty(value.answers)||nonempty(value.notes)||value.lockedRequest)&&!value.confirmedAt)
     return 'Hay un checklist SL comenzado sin confirmar. Finalízalo antes de cambiar de perfil.';
   }
   if(key.startsWith('cma_bp_review_v1:')){
    const value=read(storage,key);if(!object(value)||!object(value.answers))return unreadable;
    if(nonempty(value.answers)||nonempty(value.notes)){
     if(!value.confirmedAt||!value.sentSnapshot)return 'Hay un checklist BP comenzado sin enviar. Finalízalo antes de cambiar de perfil.';
     const sent=JSON.parse(value.sentSnapshot);
     if(!Array.isArray(sent)||sent.some(row=>!Array.isArray(row)||row.length!==3))return unreadable;
     const ids=new Set(sent.map(row=>row[0]));
     if(sent.some(([id,status,note])=>(value.answers[id]||'')!==status||(value.notes?.[id]||'')!==note)
      ||Object.keys(value.answers).some(id=>!ids.has(id))||Object.keys(value.notes||{}).some(id=>!ids.has(id)))
      return 'Hay cambios de un checklist BP pendientes de enviar.';
    }
   }
   const match=/^cma_svb_(left|front|right|cabin|door)_(?:wall|zone)_mobile_test_v1:(.+)$/.exec(key);
   if(match){const value=read(storage,key);if(!object(value))return unreadable;
    if(!svb.has(match[2]))svb.set(match[2],{});svb.get(match[2])[match[1]]=value;}
  }
  for(const [scope,zones]of svb){
   if(!Object.values(zones).some(nonempty))continue;
   if(!storage.getItem('cma_svb_submitted_v1:'+scope))return 'Hay un checklist SVB comenzado sin enviar. Finalízalo antes de cambiar de perfil.';
   const snapshot=read(storage,'cma_svb_sent_snapshot_v1:'+scope);
   // Older confirmed checklists have no fingerprint; retain their receipt.
   if(snapshot!==null){
    if(!object(snapshot))return unreadable;
    if(['left','front','right','cabin','door'].some(zone=>checklistFingerprint(zones[zone]||{})!==checklistFingerprint(snapshot[zone]||{})))
     return 'Hay cambios de un checklist SVB pendientes de enviar.';
   }
  }
  for(const [lot,zone,unit,guardCode,vehicle] of svbNoteScopes){
   const scope=`${unit}:${guardCode}:${vehicle}`,zones=svb.get(scope)||{};
   const notes=svbNotesForAnswers(storage,{lot,zone,unit,guardCode},vehicle,zones);
   const snapshot=read(storage,'cma_svb_sent_snapshot_v1:'+scope,{});
   if(checklistFingerprint(notes)!==checklistFingerprint(snapshot?._notes||{}))
    return 'Hay observaciones de un checklist SVB pendientes de enviar.';
  }
  return '';
 }catch{return unreadable;}
}

// A local route is not permission. Only a fresh server snapshot can restore a
// legacy mixed UI to an operational unit; never invent its zone/configuration.
export function returnFromAuditorSetup(storage,state,{provisional=false,unresolved=false}={}){
 if(!state){if(provisional&&!unresolved)return;throw new Error('MOBILE_PROFILE_STATE_UNCONFIRMED');}
 const identity=read(storage,'cma_authorized_auth_identity_v1');
 if(state.version!==1||!state.user_id||(identity&&identity.userId!==state.user_id))throw new Error('MOBILE_PROFILE_STATE_UNCONFIRMED');
 if(!['unit','none'].includes(state.role))throw new Error('MOBILE_PROFILE_CONFLICT');
 if(state.role==='unit'){
  const config=read(storage,'cma_unit_checklist_v1');
  const unit=state.unit;
  if(!unit?.active||!Number.isInteger(unit.current_version)||unit.current_version!==unit.authorization_version
   ||!config||serverUnitLabel(config.unit).toLowerCase()!==unit.unit.toLowerCase()||config.lot!==unit.lot)throw new Error('MOBILE_PROFILE_LOCAL_ASSIGNMENT_MISMATCH');
  // Change routing/authorization metadata only, never checklist context or work.
  storage.setItem('cma_unit',config.unit);storage.setItem('cma_lot',unit.lot);
  storage.setItem('cma_shift_start',config.shift||'');
  storage.setItem('cma_device_authorization_v1',JSON.stringify({checked:true,enforcement:true,authorized:true,unit:unit.unit,lot:unit.lot,version:unit.current_version}));
  storage.setItem('cma_authorized_auth_identity_v1',JSON.stringify({unit:config.unit,userId:state.user_id}));
 }else{
  storage.removeItem('cma_device_authorization_v1');
  if(String(storage.getItem('cma_unit')||'').startsWith('Auditor ·'))storage.removeItem('cma_unit');
 }
 storage.removeItem('cma_mobile_role_v1');
}

export function commitVerifiedAuditorRoute(storage,profile){
 const identity=read(storage,'cma_authorized_auth_identity_v1');
 if(!profile?.verified||profile.active!==true||!profile.user_id||!Number.isInteger(profile.revision)
  ||!profile.full_name||!profile.lot||!profile.zone||!profile.warehouse_id
  ||(identity&&identity.userId!==profile.user_id))throw new Error('MOBILE_PROFILE_STATE_UNCONFIRMED');
 const unit=`Auditor · ${profile.zone} · ${profile.full_name}`;
 const values={'cma_unit':unit,'cma_lot':profile.lot,'cma_authorized_auth_identity_v1':JSON.stringify({unit,userId:profile.user_id}),'cma_device_authorization_v1':null,'cma_mobile_role_v1':'auditor'};
 const before=Object.fromEntries(Object.keys(values).map(key=>[key,storage.getItem(key)]));
 try{for(const [key,value]of Object.entries(values))value===null?storage.removeItem(key):storage.setItem(key,value);}
 catch(error){for(const [key,value]of Object.entries(before))try{value===null?storage.removeItem(key):storage.setItem(key,value);}catch{}throw error;}
}
