import{SVB_LEFT_WALL_SECTIONS as leftSections,sectionStatus,leftRequiredSections,pinSvbLeftVersion}from"./svb-left-wall-data.js?v=327";
import{unitSvbFrontSections,frontSectionStatus,frontRequiredSections}from"./svb-front-wall-data.js?v=327";
import{SVB_RIGHT_ZONE_SECTIONS as rightSections,rightZoneStatus}from"./svb-right-zone-data.js?v=327";
import{svbGuardStatus,svbGuardLabel}from"./svb-guard-window.js?v=327";
import{SVB_DOOR_SECTIONS as doorSections,doorSectionStatus,doorRequired}from"./svb-door-data.js?v=327";
import{cabinStatus}from"./svb-cabin-data.js?v=327";
import{readSvbVehicleAssignment,writeSvbVehicleAssignment}from"./svb-vehicle-assignment.js?v=327";
import { installSvbSendReminder, svbAnswerSnapshot, svbReviewComplete, rememberSvbSubmission, svbSentSnapshotKey } from './svb-send-reminder.js?v=327';
import { checklistFingerprint } from './checklist-send-reminder.js?v=327';
import {unitSvbRightSections} from './svb-template.js?v=327';
import {readChecklistPending,beginChecklistAttempt,failChecklistAttempt,confirmChecklistAttempt,checklistPendingText,checklistPendingLabel,showChecklistPendingDialog} from './checklist-pending.js?v=327';
let submitting = false;
import {withRequestDeadline,REQUEST_TIMEOUT_MESSAGE} from './request-deadline.js?v=327';

document.querySelector(".head h1 small").textContent="v327";

// Retain the existing controls/handlers while making the send action prominent.
const fixedPanel=document.createElement('section'),scrollPanel=document.createElement('section');
fixedPanel.className='checklist-fixed';scrollPanel.className='checklist-scroll';
for(const selector of ['.head','#vehicleCard','#submitChecklist','#submitStatus'])fixedPanel.append(document.querySelector(selector));
for(const selector of ['#zonesPanel','#zonesLegend'])scrollPanel.append(document.querySelector(selector));
document.querySelector('.app').append(fixedPanel,scrollPanel);
document.querySelector('.head .tag')?.remove();
document.querySelector('.head h2')?.remove();

const SUPABASE_URL="https://dfnywetqnccykzjyihzq.supabase.co",SUPABASE_KEY="sb_publishable_fjxFCzJNnWQLar26ObYgRw_oK9w3yDI";
const byId=id=>document.getElementById(id),read=key=>{try{return JSON.parse(localStorage.getItem(key)||"{}")}catch{return{}}};
const guardInfo=document.createElement("p");guardInfo.id="guardInfo";guardInfo.style.cssText="padding:12px;border:2px solid #006477;border-radius:12px;background:#e8f4f6;font-weight:800;text-align:center";document.querySelector(".head").append(guardInfo);
const context=read("cma_svb_checklist_context_v1"),scope=`${context.unit||"TSU"}:${context.guardCode||"guardia"}`;
let vehicle=readSvbVehicleAssignment(localStorage,context.unit,context.guardCode);
const pendingScope=()=>({...context,type:'SVB',vehicle});
const pendingRecord=()=>context.unit&&context.lot&&context.zone&&context.guardCode&&vehicle?readChecklistPending(localStorage,pendingScope()):null;
let storageWarning='';
function pendingStatus(){const row=pendingRecord();return storageWarning||(row?`⚠ Checklist pendiente de confirmar. ${checklistPendingLabel(row)}. ${checklistPendingText(row)}`:'');}
const draftKey=zone=>`cma_svb_${zone}_${zone==="right"?"zone":"wall"}_mobile_test_v1:${scope}:${vehicle}`;
const zoneAnswers=zone=>read(draftKey(zone));
function state(zone){const answers=zoneAnswers(zone);if(zone==="cabin")return cabinStatus(answers);const confirmed=Boolean(localStorage.getItem(`cma_svb_submitted_v1:${scope}:${vehicle}`));if(zone==="door"){if(!doorRequired(answers,confirmed))return"exempt";const values=doorSections.map(s=>doorSectionStatus(s,answers));return values.includes("pending")?"pending":values.includes("issue")?"issue":"ok"}const sections=zone==="left"?leftRequiredSections(leftSections,answers,confirmed,pinSvbLeftVersion(localStorage,context,vehicle)):zone==="front"?frontRequiredSections(unitSvbFrontSections(localStorage,context,vehicle),answers,confirmed):unitSvbRightSections(localStorage,context,vehicle),status=zone==="left"?sectionStatus:zone==="front"?frontSectionStatus:rightZoneStatus,values=sections.map(s=>status(s,answers));return !values.length||values.includes("pending")?"pending":values.includes("issue")?"issue":"ok"}
function paint(id,value){const el=byId(id);el.classList.remove("pending","ok","issue","exempt");el.classList.add(value);el.querySelector("small").textContent=value==="exempt"?"No incluida en el envío anterior":"Revisar zona"}
const SESSION_KEY="sb-dfnywetqnccykzjyihzq-auth-token";
function storedSession(){try{const value=JSON.parse(localStorage.getItem(SESSION_KEY)||"null");return{root:value,session:value?.currentSession||value}}catch{return{root:null,session:null}}}
async function refreshSession(signal){const{root,session}=storedSession();if(!session?.refresh_token)throw new Error("AUTH_SESSION_EXPIRED");const response=await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`,{signal,method:"POST",headers:{apikey:SUPABASE_KEY,"Content-Type":"application/json"},body:JSON.stringify({refresh_token:session.refresh_token})});if(!response.ok)throw new Error("AUTH_SESSION_EXPIRED");const next=await response.json();if(signal.aborted)throw new Error('CHECKLIST_REQUEST_TIMEOUT');localStorage.setItem(SESSION_KEY,JSON.stringify(root?.currentSession?{...root,currentSession:next}:next));return next.access_token}
async function sendChecklist(token, answers, signal){return fetch(`${SUPABASE_URL}/rest/v1/rpc/submit_svb_checklist`,{signal,method:"POST",headers:{apikey:SUPABASE_KEY,Authorization:`Bearer ${token}`,"Content-Type":"application/json"},body:JSON.stringify({p_guard_code:context.guardCode,p_vehicle_label:vehicle,p_guard_started_at:context.guardStartedAt,p_answers:answers})})}
function submissionError(reason){if(reason.includes("CHECKLIST_GUARD_EXPIRED"))return"La guardia ha finalizado. No se ha enviado el checklist anterior. Vuelve a Registro de consumo para abrir el nuevo turno.";if(reason.includes("CHECKLIST_GUARD_TOO_EARLY"))return"El checklist de la próxima guardia se puede realizar desde una hora antes del inicio.";if(reason.includes("DEVICE_NOT_AUTHORIZED"))return"Este dispositivo ya no consta como autorizado. Vuelve al registro de consumo.";if(reason.includes("UNIT_WAREHOUSE_NOT_CONFIGURED"))return"La unidad no tiene almacén configurado. Contacta con supervisión.";if(reason.includes("INVALID_SVB_CHECKLIST"))return"No se ha podido validar el checklist. Vuelve a entrar desde Registro de consumo.";if(reason.includes("AUTH_SESSION_EXPIRED"))return"La sesión del dispositivo ha caducado. Vuelve a Registro de consumo y entra otra vez al checklist.";return"No se ha podido completar el envío. El checklist sigue guardado; vuelve a intentarlo."}
function render(){
 const pending=pendingStatus();byId('submitStatus').classList.toggle('pending-warning',Boolean(pending));byId('submitStatus').setAttribute('role',pending?'alert':'status');
 const guardStatus=svbGuardStatus(context);guardInfo.textContent=svbGuardLabel(context);
 const guardValid=guardStatus==="current"||guardStatus==="upcoming";
 if(!guardValid){byId("submitChecklist").disabled=true;byId("submitStatus").textContent=pending||guardInfo.textContent;for(const id of["left","front","right","cabin","door"])byId(id).classList.add("locked");return}
 const validContext=context.checklist==="SVB"&&context.unit&&context.lot&&context.zone,valid=validContext&&/^\d{4}$/.test(vehicle);
 byId("unitNumber").textContent=context.unit||"—";byId("vehicleNumber").textContent=valid?vehicle:"—";
 byId("vehicleCard").classList.toggle("confirmed",valid);byId("vehicleSummary").classList.toggle("hidden",!valid);
 byId("vehicleSetup").classList.toggle("hidden",valid);byId("vehicleSetup").style.display=valid?"none":"grid";
 byId("zonesPanel").classList.toggle("hidden",!valid);byId("zonesLegend").classList.toggle("hidden",!valid);
 for(const id of["left","front","right","cabin","door"])byId(id).classList.toggle("locked",!valid);
 byId("vehicleMsg").textContent=valid?"":`Introduce las 4 cifras del vehículo que lleva ${context.unit}.`;
 if(!valid)return;
 const states=["left","front","right","cabin","door"].map(id=>[id,state(id)]);states.forEach(([id,value])=>paint(id,value));
 const complete=states.every(([,value])=>value!=="pending"),button=byId("submitChecklist");
 button.classList.toggle("hidden",false);button.disabled=!complete || submitting;
 const confirmed=Boolean(localStorage.getItem(`cma_svb_submitted_v1:${scope}:${vehicle}`));
 const sentSnapshot=localStorage.getItem(svbSentSnapshotKey(context,vehicle));
 let currentSnapshot;
 try{currentSnapshot=svbAnswerSnapshot(localStorage,context,vehicle);}catch{button.disabled=true;byId('submitStatus').textContent='No se pueden leer las observaciones guardadas. Las marcas se conservan. No borres datos; avisa a supervisión.';return;}
 const changed=confirmed && sentSnapshot && sentSnapshot!==checklistFingerprint(currentSnapshot);
 button.textContent=confirmed?"Reenviar checklist actualizado":"Finalizar y enviar checklist";
 if(!submitting)byId("submitStatus").textContent=pending||(complete?(confirmed&&!changed?"✓ Checklist enviado y confirmado correctamente.":changed?"Hay cambios pendientes de enviar.":"Todas las zonas revisadas. Falta enviar."):"Completa las cinco zonas para poder enviarlo.");
}
byId("saveVehicle").onclick=()=>{const next=byId("vehicleInput").value.replace(/\D/g,"").slice(0,4);if(!writeSvbVehicleAssignment(localStorage,context.unit,next)){byId("vehicleMsg").textContent="La rotulación debe tener 4 cifras.";return}vehicle=next;render()};
byId("changeVehicle").onclick=()=>{byId("vehicleSummary").classList.add("hidden");byId("vehicleSetup").classList.remove("hidden");byId("vehicleSetup").style.display="grid";byId("vehicleInput").value=vehicle;byId("vehicleInput").focus()};
byId("submitChecklist").onclick=async()=>{
 const button=byId("submitChecklist"),status=byId("submitStatus");
 if(submitting)return;
 if(!["current","upcoming"].includes(svbGuardStatus(context))){render();return}
 let answers;try{answers=svbAnswerSnapshot(localStorage,context,vehicle);}catch{showChecklistPendingDialog('No se pueden leer las observaciones guardadas. No se ha enviado nada. No borres datos; avisa a supervisión.',checklistPendingLabel(pendingScope()));return;}
 const confirmed=Boolean(localStorage.getItem(`cma_svb_submitted_v1:${scope}:${vehicle}`));
 if(!svbReviewComplete(answers,confirmed)){render();return}
 submitting=true;button.disabled=true;byId("changeVehicle").disabled=true;status.textContent="Enviando checklist...";
 let attempt,receivedAt;
 try{
  attempt=beginChecklistAttempt(localStorage,pendingScope());storageWarning='';
  await withRequestDeadline(async signal=>{
   let token=storedSession().session?.access_token;if(!token)token=await refreshSession(signal);
   if(signal.aborted)throw new Error('CHECKLIST_REQUEST_TIMEOUT');
   let response=await sendChecklist(token,answers,signal);
   if(response.status===401){token=await refreshSession(signal);if(signal.aborted)throw new Error('CHECKLIST_REQUEST_TIMEOUT');response=await sendChecklist(token,answers,signal)}
   if(!response.ok)throw new Error(await response.text());
   const confirmation=await response.json();if(!confirmation?.submitted_at)throw new Error('CHECKLIST_CONFIRMATION_MISSING');receivedAt=confirmation.submitted_at;
  });
  localStorage.setItem(`cma_svb_submitted_v1:${scope}:${vehicle}`,new Date().toISOString());
  rememberSvbSubmission(localStorage,context,vehicle,answers);
  confirmChecklistAttempt(localStorage,attempt,receivedAt);
  status.textContent="✓ Checklist enviado y confirmado correctamente.";button.textContent="Reenviar checklist actualizado";
 }catch(error){
  try{failChecklistAttempt(localStorage,attempt,error);}catch{}
  if(!attempt)storageWarning='No se ha podido guardar el aviso de envío en este móvil. No se ha enviado el checklist. No borres los datos y avisa a supervisión.';
  const message=storageWarning||(error?.message==='CHECKLIST_REQUEST_TIMEOUT'?REQUEST_TIMEOUT_MESSAGE:error instanceof TypeError?"No hay conexión. El checklist sigue guardado y pendiente de enviar; reintenta cuando vuelva la cobertura.":submissionError(String(error?.message||error)));
  showChecklistPendingDialog(message,checklistPendingLabel(pendingScope()));
 }
 finally{submitting=false;byId("changeVehicle").disabled=false;render();}
};
installSvbSendReminder({overview:true,send:()=>byId("submitChecklist").onclick(),canPrompt:()=>!submitting});
addEventListener("pageshow",render);addEventListener("focus",render);document.addEventListener("visibilitychange",()=>{if(!document.hidden)render()});setInterval(()=>{guardInfo.textContent=svbGuardLabel(context);if(!["current","upcoming"].includes(svbGuardStatus(context)))render()},15000);render();
const restoredPending=pendingRecord();if(restoredPending)showChecklistPendingDialog(checklistPendingText(restoredPending),checklistPendingLabel(restoredPending));




