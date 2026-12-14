import React, { useEffect, useRef, useState } from "react";
import {withRequestDeadline,REQUEST_TIMEOUT_MESSAGE} from '../public/checklists/request-deadline.js';
import { DEMO_ITEMS, VEHICLE_TYPES, demoKey, completeDemo, closeDemoShift, closeTsnuShiftAutomatically, readDemo, saveDemo, filterDemo, shouldAutoCloseTsnuShift } from "./checklist-demo.mjs";
import { ensureAnonymousSession, supabase } from "./supabase.js";
import { newOperationId, queueTsnuOperation, readTsnuOutbox, readTsnuShift, saveTsnuShift, rpcForTsnuOperation, syncTsnuOutbox, removeTsnuShiftOperations, isTsnuConnectivityError } from "./tsnu-outbox.mjs";
import "./checklist-demo.css";
import { materialDisplayName } from "./material-display.mjs";
import { tsnuChecklistGroups, tsnuChecklistLabel, tsnuChecklistItemLabel } from './tsnu-checklist-catalog.mjs';
import {isB1103Checklist} from './b1103-provisional.mjs';
import {B1103_CURRENT_VERSION} from './b1103-revised.mjs';
import B1103ChecklistReferenceMap from './B1103ChecklistReferenceMap.jsx';
import ChecklistObservation from './ChecklistObservation.jsx';
import {checklistIssueNotes} from './checklist-observation.mjs';
import { checklistItems } from './checklist-demo.mjs';
import { showChecklistSendReminder } from '../public/checklists/checklist-send-reminder.js';
import {showChecklistPendingDialog,dismissChecklistPendingDialog} from '../public/checklists/checklist-pending.js';
import {TSNU_FINISH_REMINDER_TEXT,TSNU_FINISH_REMINDER_DURATION_MS} from './tsnu-finish-reminder.mjs';

const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`; };
function Modal({ title, children, close, footer }) {
  useEffect(() => { const fn = (e) => { if(e.key === "Escape") close(); }; document.addEventListener("keydown", fn); return () => document.removeEventListener("keydown", fn); }, [close]);
  return <div className="modal-backdrop checklist-backdrop"><section className="card checklist-modal" role="dialog" aria-modal="true" aria-label={title}>
    <header><h2>{title}</h2><button autoFocus className="secondary" aria-label="Cerrar checklist" onClick={close}>×</button></header>
    <div className="checklist-body">{children}</div><footer>{footer}<button className="secondary" onClick={close}>Cerrar</button></footer>
  </section></div>;
}
export default function ChecklistDemo({ unit, lot, zone, warehouse, shift, reportsOnly = false, assignedChecklist = "", production = false, materials = DEMO_ITEMS }) {
  const [date, setDate] = useState(today), [phase, setPhase] = useState("open"), [open,setOpen] = useState(false), [report,setReport] = useState(false);
  const [draft,setDraft] = useState(null), [notice,setNotice] = useState(""), [busy,setBusy] = useState(false), [rows,setRows] = useState([]);
  const [activeShift,setActiveShift] = useState(null), [material,setMaterial] = useState({}), [closeOpen,setCloseOpen] = useState(false);
  const [finishReminderVisible,setFinishReminderVisible] = useState(false);
  const [vehicleType,setVehicleType] = useState("TSU"), [materialSearch,setMaterialSearch]=useState(""), [syncing,setSyncing]=useState(false);
  const [recoveryShiftId,setRecoveryShiftId]=useState(""), [recoveryOpen,setRecoveryOpen]=useState(false), [recoveryPin,setRecoveryPin]=useState("");
  const syncLock=useRef(false), resyncRequested=useRef(false);
  const completionPrompted=useRef(false), finishLock=useRef(false);
  const pendingWarningShown=useRef(false);
  const daily = (assignedChecklist || vehicleType) === "TSNU";
  const pendingChecklists=production&&daily?readTsnuOutbox(localStorage).filter(row=>row.type==='checklist'&&(!row.lot||row.lot===lot)&&(!row.unit||row.unit===unit)&&(!row.zone||row.zone===zone)):[];
  const tsnuPendingMessage='El servidor todavía no ha confirmado el checklist. Sigue guardado en este móvil y se reintentará al recuperar la conexión. No borres los datos de la aplicación.';
  useEffect(()=>{if(!pendingChecklists.length){pendingWarningShown.current=false;dismissChecklistPendingDialog();return;}if(pendingWarningShown.current||busy||syncing)return;
    pendingWarningShown.current=true;showChecklistPendingDialog(tsnuPendingMessage,`${unit} · ${pendingChecklists.length} checklist(s) pendiente(s)`);
  },[pendingChecklists.length,busy,syncing,unit]);
  const [from,setFrom] = useState(today), [to,setTo] = useState(today), [zoneFilter,setZoneFilter] = useState(""), [warehouseFilter,setWarehouseFilter] = useState(""), [lotFilter,setLotFilter] = useState("");
  useEffect(() => { if(!notice) return; const timer=setTimeout(()=>setNotice(""),4000); return ()=>clearTimeout(timer); },[notice]);
  useEffect(() => {
    if(!finishReminderVisible) return;
    const timer=setTimeout(()=>setFinishReminderVisible(false),TSNU_FINISH_REMINDER_DURATION_MS);
    return ()=>clearTimeout(timer);
  },[finishReminderVisible]);
  useEffect(() => {
    if (!open) { completionPrompted.current=false; return; }
    if (!draft || completionPrompted.current || !checklistItems(draft).every(item => draft.answers?.[item]==='ok')) return;
    completionPrompted.current=true;
    return showChecklistSendReminder('first', finish);
  }, [open,draft]);
  useEffect(()=>{
    if(!production||!daily)return;
    expireLocalShift();
    setActiveShift(readTsnuShift(localStorage,unit,lot));
    const refresh=()=>{expireLocalShift();void syncProduction();};
    const visible=()=>{if(document.visibilityState==='visible')refresh();};
    window.addEventListener('online',refresh);
    window.addEventListener('focus',refresh);
    document.addEventListener('visibilitychange',visible);
    const timer=setInterval(()=>{if(expireLocalShift())void syncProduction();},30000);
    void syncProduction();
    return()=>{clearInterval(timer);window.removeEventListener('online',refresh);window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',visible);};
  },[production,daily,unit,lot]);
  function expireLocalShift(){
    if(!production||!daily)return false;
    const stored=readTsnuShift(localStorage,unit,lot);
    if(shouldAutoCloseTsnuShift(stored)){
      const closed=closeTsnuShiftAutomatically(stored);
      queueTsnuOperation(localStorage,{localId:`finish:auto:${closed.sessionId}`,type:'finish',shiftId:closed.sessionId,at:closed.endedAt,closeSource:'automatic'});
      saveTsnuShift(localStorage,null);
      setActiveShift(null);
      setDraft(current=>current?.sessionId===closed.sessionId ? null : current);
      setOpen(false);
      setCloseOpen(false);
      setMaterial({});
      setNotice(stored.completed
        ? "La guardia anterior se ha cerrado automáticamente. Ya puedes iniciar el checklist de la nueva guardia."
        : "La guardia anterior se ha cerrado automáticamente como checklist no realizado. Ya puedes iniciar la nueva guardia.");
      return true;
    }
    return false;
  }
  async function syncProduction(showResult=false){
    if(!production)return null;
    if(syncLock.current){resyncRequested.current=true;return null;}
    syncLock.current=true;setSyncing(true);
    try{await withRequestDeadline(()=>ensureAnonymousSession());const result=await syncTsnuOutbox(localStorage,async operation=>{const [name,args]=rpcForTsnuOperation(operation);const {data,error}=await withRequestDeadline(signal=>supabase.rpc(name,args).abortSignal(signal));if(error)throw error;if(operation.type==='checklist'&&!data?.checklist_submitted_at)throw new Error('CHECKLIST_CONFIRMATION_MISSING');});const failure=result.failed[0],failedShift=failure&&!isTsnuConnectivityError(failure.error)?failure.operation?.shiftId||"":"";setRecoveryShiftId(failedShift);if(showResult){setNotice(result.failed.length?failedShift?"Hay una sesión anterior bloqueando la sincronización. Utiliza la recuperación supervisada.":/CHECKLIST_REQUEST_TIMEOUT/.test(String(failure?.error?.message||failure?.error||''))?REQUEST_TIMEOUT_MESSAGE:"No se ha confirmado la sincronización: los registros continúan guardados en este dispositivo. Reintenta cuando tengas conexión.":result.synced.length?`Pendientes sincronizados correctamente (${result.synced.length})`:"No hay registros pendientes");if(failedShift)setRecoveryOpen(true);}return result;}
    catch(error){if(showResult)setNotice(/CHECKLIST_REQUEST_TIMEOUT/.test(error.message||'')?REQUEST_TIMEOUT_MESSAGE:"No se ha confirmado la sincronización: los registros continúan guardados en este dispositivo");return null;}finally{syncLock.current=false;setSyncing(false);if(resyncRequested.current){resyncRequested.current=false;queueMicrotask(()=>void syncProduction());}}
  }
  function start() {
    try {
      const expired=expireLocalShift();
      const current=production&&daily ? readTsnuShift(localStorage,unit,lot) : activeShift;
      if (production && daily && !expired && current && !current.completed) {
        setActiveShift(current);
        setDraft(current);
        setOpen(true);
        return;
      }
      const sessionId = daily ? `${Date.now()}-${Math.random().toString(36).slice(2)}` : undefined;
      const startedAt = new Date().toISOString();
      const sessionDate = production && daily ? today() : date;
      const identity = { unit,lot,zone,warehouse,date:sessionDate,service: daily ? "TSNU" : "TSU",vehicleType: assignedChecklist || vehicleType,shift: daily ? "" : shift || "07:00",sessionId,startedAt,...(isB1103Checklist(unit)?{checklistVersion:B1103_CURRENT_VERSION}:{}) };
      if(production&&daily){const id=newOperationId(),next={...identity,sessionId:id,id,answers:{},completed:false};queueTsnuOperation(localStorage,{localId:`start:${id}`,type:'start',shiftId:id,at:next.startedAt});saveTsnuShift(localStorage,next);setActiveShift(next);setDraft(next);setOpen(true);void syncProduction();return;}
      const existing = daily ? null : readDemo(localStorage).find((r) => demoKey(r) === demoKey(identity));
      const next = { answers: {}, notes: {}, completed:false, ...existing, ...identity, phase: daily ? "open" : phase };
      saveDemo(localStorage,next);
      if(!daily && phase === "closed") { setNotice("Ya no se puede realizar el checklist. Solo tienes dos horas desde el inicio de la guardia. (Prueba fuera de plazo)"); return; }
      setDraft(next); setOpen(true);
    } catch(e) { setNotice(e.message || "No se ha podido guardar la prueba local."); }
  }
  function edit(item,field,value) {
    if(expireLocalShift()) {void syncProduction();return;}
    const next = {...draft, completed:false, [field]:{...draft[field],[item]:value}};
    setDraft(next);
    if(production&&daily)setActiveShift(next);
    try { if(production) saveTsnuShift(localStorage,next); else saveDemo(localStorage,next); } catch { setNotice("No se ha podido guardar el borrador en este navegador."); }
  }
  async function finish() {
    if(finishLock.current)return;
    if(expireLocalShift()) {void syncProduction();return;}
    finishLock.current=true;setBusy(true);
    try { const result=completeDemo(draft); if(production){queueTsnuOperation(localStorage,{localId:`checklist:${result.sessionId}`,type:'checklist',shiftId:result.sessionId,answers:result.answers,notes:checklistIssueNotes(result),unit,lot,zone,startedAt:result.startedAt});saveTsnuShift(localStorage,result);}else saveDemo(localStorage,result); setActiveShift(result); setMaterial({}); setOpen(false); if(production){setNotice("Checklist guardado en este dispositivo. Comprobando el envío...");await syncProduction();const pending=readTsnuOutbox(localStorage).some(row=>row.shiftId===result.sessionId&&row.type==='checklist');setNotice(pending?'':"Checklist enviado y confirmado correctamente.");if(pending){pendingWarningShown.current=true;showChecklistPendingDialog(tsnuPendingMessage,`${unit} · ${result.date}`);}}else setNotice("Checklist guardado correctamente"); }
    catch(e) { setNotice(e.message || "No se ha podido guardar la prueba."); }
    finally {finishLock.current=false;setBusy(false);}
  }
  function sendMaterial() {
    if (!Object.values(material).some(Number)) return setNotice("Selecciona algún material antes de enviarlo");
    if(production){const selected=Object.fromEntries(Object.entries(material).filter(([,n])=>Number(n)>0)),operationId=newOperationId();queueTsnuOperation(localStorage,{localId:`withdrawal:${operationId}`,type:'withdrawal',operationId,shiftId:activeShift.sessionId,materials:selected});setMaterial({});void syncProduction();setNotice("Consumo guardado. Se sincronizará automáticamente");return;}
    setMaterial({}); setNotice("Consumo enviado correctamente (simulación local)");
  }
  async function finishShift() {
    try { const result=closeDemoShift(activeShift,Object.values(material).some(Number)); if(production){queueTsnuOperation(localStorage,{localId:`finish:${result.sessionId}`,type:'finish',shiftId:result.sessionId,at:result.endedAt,closeSource:'manual'});saveTsnuShift(localStorage,null);}else saveDemo(localStorage,result); setActiveShift(null); setCloseOpen(false); setMaterial({}); if(daily)setFinishReminderVisible(true); if(production){setNotice("Guardia cerrada en este dispositivo. Comprobando el envío...");await syncProduction();setNotice(readTsnuOutbox(localStorage).some(row=>row.shiftId===result.sessionId)?"Guardia cerrada en este dispositivo, pendiente de sincronizar.":"Guardia finalizada y confirmada correctamente.");}else setNotice("Guardia finalizada correctamente"); }
    catch(e) { setCloseOpen(false); setNotice(e.message); }
  }
  async function recoverTsnuShift() {
    if(!recoveryShiftId||!recoveryPin)return;
    setSyncing(true);
    try{
      await ensureAnonymousSession();
      const {error}=await supabase.rpc('recover_my_tsnu_session',{p_admin_pin:recoveryPin,p_shift_id:recoveryShiftId});
      if(error)throw error;
      removeTsnuShiftOperations(localStorage,recoveryShiftId);
      if(activeShift?.sessionId===recoveryShiftId){saveTsnuShift(localStorage,null);setActiveShift(null);setMaterial({});}
      setRecoveryPin("");setRecoveryOpen(false);setRecoveryShiftId("");
      setNotice("Sesión recuperada. Los movimientos ya confirmados se conservan y el dispositivo puede continuar.");
      setTimeout(()=>void syncProduction(),0);
    }catch(error){setNotice(/ADMIN_PIN_REQUIRED/.test(String(error?.message||error))?"PIN de supervisión incorrecto":"No se ha podido recuperar la sesión. No se ha borrado ningún pendiente.");}
    finally{setSyncing(false);}
  }
  function showReport() {
    try { setRows(readDemo(localStorage)); setReport(true); } catch(e) { setNotice(e.message); }
  }
  async function download() {
    setBusy(true);
    try {
      const selected = filterDemo(readDemo(localStorage),{lot:lotFilter,zone:zoneFilter,warehouse:warehouseFilter,from,to});
      if(!selected.length) throw new Error("No hay pruebas para estas fechas y filtros en este navegador.");
      const { downloadChecklistDemo } = await import("./checklist-demo-export.mjs");
      await downloadChecklistDemo(selected);
    } catch(e) { setNotice(e.message || "No se ha podido generar el Excel de prueba."); }
    finally {setBusy(false);}
  }
  const options = (field, records=rows) => [...new Set(records.map(r=>r[field]))].sort();
  const checklistQueued = production && activeShift?.completed && readTsnuOutbox(localStorage).some(row=>row.shiftId===activeShift.sessionId && row.type==='checklist');
  const checklistSyncError = production && activeShift && readTsnuOutbox(localStorage).some(row=>row.shiftId===activeShift.sessionId && row.type==='checklist' && row.lastSyncError);
  return <div className="checklist-demo">
    {daily&&finishReminderVisible&&<div className="tsnu-finish-reminder-floating" role="status" aria-live="polite"><strong>Recordatorio</strong><span>{TSNU_FINISH_REMINDER_TEXT}</span></div>}
    {pendingChecklists.length>0&&<section className="card" role="alert" data-checklist-pending-banner style={{border:'2px solid #b45309',background:'#fff7e6',color:'#713f12'}}><strong>⚠ Checklist pendiente de confirmar ({pendingChecklists.length})</strong><p>{tsnuPendingMessage}</p>{pendingChecklists.map(row=><p key={row.localId}>{row.unit||'Guardia anterior'}{row.startedAt?` · ${new Date(row.startedAt).toLocaleString('es-ES',{timeZone:'Europe/Madrid'})}`:''}</p>)}<button className="secondary full" disabled={syncing} onClick={()=>syncProduction(true)}>{syncing?'Sincronizando...':'Reintentar envío del checklist'}</button></section>}
    {reportsOnly ? <button className="secondary" onClick={showReport}>Checklist · informes de prueba</button> : <div className="card checklist-demo-card">
      {!daily || !activeShift || !activeShift.completed ? <button className="checklist-yellow" onClick={start}>{daily && activeShift ? "Continuar checklist pendiente" : daily ? `Iniciar guardia y realizar checklist${production?'':' · PRUEBA'}` : "Checklist de material · PRUEBA"}</button> : <div className="checklist-active-banner">{checklistQueued ? "Checklist guardado · Pendiente de sincronizar" : "✓ Checklist confirmado · Guardia activa"}</div>}
      {checklistSyncError && <p className="checklist-pending-warning" role="alert">El checklist todavía no se ha confirmado. Pulsa «Sincronizar pendientes»; si continúa el error, avisa a supervisión. No borres los datos de la aplicación.</p>}
      {production&&daily&&recoveryShiftId&&<section className="tsnu-recovery-warning" role="alert"><strong>Sincronización bloqueada</strong><span>Una sesión anterior necesita revisión de supervisión.</span><button className="danger full" onClick={()=>setRecoveryOpen(true)}>Recuperación supervisada</button></section>}
      <p>{production ? `Almacén asignado: ${warehouse}. Los consumos enviados actualizan el stock.` : "Solo simulación. No afecta al consumo ni al stock."}</p>
      {assignedChecklist ? <p><strong>Checklist asignado: {daily ? `TSNU · ${tsnuChecklistLabel(unit)}` : assignedChecklist === "TSU" ? "SVB" : assignedChecklist}</strong> · {daily?'Tipo detectado automáticamente por el indicativo.':'Solo la administración cambia la asignación.'}</p> : <label>Tipo de vehículo / checklist de prueba<select value={vehicleType} onChange={e=>setVehicleType(e.target.value)}>{VEHICLE_TYPES.map(v=><option key={v} value={v}>{v === "TSU" ? "SVB" : v}</option>)}</select></label>}
      {!production&&<small>Los cuatro tipos usan ejemplos provisionales. La asignación real queda reservada a supervisión.</small>}
      {!production&&<div className="checklist-controls"><label>{daily ? "Fecha del checklist de prueba" : "Fecha de guardia de prueba"}<input type="date" value={date} onChange={e=>setDate(e.target.value)} /></label>
      {!daily && <label>Reloj de prueba<select value={phase} onChange={e=>setPhase(e.target.value)}><option value="open">Dentro de las dos primeras horas</option><option value="closed">Fuera de plazo (dos horas o más)</option></select></label>}</div>}
      {daily ? <small>TSNU: cada nueva tripulación inicia una guardia y realiza su propio checklist, aunque sea el mismo día.</small> : <small>Inicio asignado: {shift || "07:00"}. Puedes probar cualquier horario sin cambiar la guardia real.</small>}
      {!production&&<button className="secondary" onClick={showReport}>Ver informes de prueba</button>}
      {daily && activeShift?.completed && <section className="checklist-material-demo"><h3>Material retirado</h3><p className="muted small">Disponible después de enviar el checklist.</p><p className="tsnu-finish-reminder" role="status">Al terminar el turno, pulsa «Finalizar guardia» para dejar la unidad preparada para la siguiente tripulación.</p><label>Buscar material<input value={materialSearch} onChange={e=>setMaterialSearch(e.target.value)} placeholder="Escribe el nombre..."/></label>{materials.filter(item=>materialDisplayName(item).toLowerCase().includes(materialSearch.toLowerCase())).map(item=><div className={`material${(material[item]||0)>0?' material-selected':''}`} key={item}><span>{materialDisplayName(item)}</span><div className="counter"><button onClick={()=>setMaterial(v=>({...v,[item]:Math.max(0,(v[item]||0)-1)}))}>-</button><span className="qty">{material[item]||0}</span><button onClick={()=>setMaterial(v=>({...v,[item]:(v[item]||0)+1}))}>+</button></div></div>)}<div className="tsnu-shift-actions"><button className="primary full" onClick={sendMaterial}>Enviar consumo</button><button className="secondary full sync-button" onClick={()=>syncProduction(true)} disabled={!production||syncing}>{syncing?'Sincronizando...':`Sincronizar pendientes (${production?readTsnuOutbox(localStorage).length:0})`}</button><button className="danger full" onClick={()=>setCloseOpen(true)}>Finalizar guardia</button></div></section>}
    </div>}
    {open && draft && <Modal title={`Checklist de material${production?'':' · PRUEBA'}`} close={()=>setOpen(false)} footer={<button className="primary" disabled={busy} onClick={finish}>{busy?'Enviando...':production?'Enviar checklist':'Guardar checklist de prueba'}</button>}>
      <p><strong>{unit} · {draft.date} · {daily ? `TSNU · ${tsnuChecklistLabel(draft.unit)}` : draft.vehicleType === "TSU" ? "SVB" : draft.vehicleType}</strong><br/>{production?'Comprueba todos los elementos antes de enviar.':'Lista provisional de prueba.'}</p>
      {daily&&isB1103Checklist(draft.unit)?<B1103ChecklistReferenceMap version={draft.checklistVersion || 'tsnu-b1103-provisional-v1'} answers={draft.answers} notes={draft.notes||{}} onNoteChange={(item,value)=>edit(item,'notes',value)} onChange={(item,value)=>edit(item,'answers',value)} disabled={busy}/>: (daily ? tsnuChecklistGroups(draft.unit) : [["Material",DEMO_ITEMS]]).map(([group,items])=><section key={group}><h3 className="checklist-group-title">{group}</h3>{items.map(item=><div className={`checklist-item ${draft.answers[item]==='ok'?'checklist-row-ok':draft.answers[item]==='issue'?'checklist-row-issue':''}`} key={item}><strong>{daily ? tsnuChecklistItemLabel(item) : item}</strong><div className="checklist-choices">
        <button title="Correcto" aria-label={`${item}: correcto`} aria-pressed={draft.answers[item]==="ok"} className={draft.answers[item]==="ok"?"checklist-ok":"checklist-ok checklist-unselected"} onClick={()=>edit(item,"answers","ok")}>✓</button>
        <button title="Incidencia" aria-label={`${item}: incidencia`} aria-pressed={draft.answers[item]==="issue"} className={draft.answers[item]==="issue"?"checklist-issue":"checklist-issue checklist-unselected"} onClick={()=>edit(item,"answers","issue")}>✕</button>
      </div>{draft.answers[item]==='issue'&&<ChecklistObservation label={daily?tsnuChecklistItemLabel(item):item} value={draft.notes?.[item]||''} disabled={busy} onChange={value=>edit(item,'notes',value)}/>}</div>)}</section>)}
    </Modal>}
    {closeOpen && <Modal title="Finalizar guardia" close={()=>setCloseOpen(false)} footer={<button className="danger" onClick={finishShift}>Finalizar guardia</button>}><p>¿Seguro que quieres finalizar la guardia? Después deberás iniciar una nueva guardia y realizar otro checklist.</p>{Object.values(material).some(Number)&&<p className="checklist-pending-warning">Hay material seleccionado pendiente de enviar.</p>}</Modal>}
    {recoveryOpen&&<Modal title="Recuperación supervisada" close={()=>{setRecoveryOpen(false);setRecoveryPin("");}} footer={<button className="danger" disabled={syncing||!recoveryPin} onClick={recoverTsnuShift}>{syncing?"Recuperando...":"Confirmar recuperación"}</button>}><p>Solo se aislará la sesión TSNU con error. Los movimientos ya confirmados, las demás sesiones y las demás unidades se conservarán.</p><label>PIN de supervisión<input type="password" inputMode="numeric" autoComplete="new-password" value={recoveryPin} onChange={e=>setRecoveryPin(e.target.value.replace(/\D/g,"").slice(0,12))}/></label></Modal>}
    {report && <Modal title="Informes de checklist · PRUEBA" close={()=>setReport(false)} footer={<button className="primary" disabled={busy} onClick={download}>{busy?"Preparando...":"Descargar Excel de prueba"}</button>}>
      <p>Solo pruebas guardadas en este navegador. No incluye las unidades reales ni sincroniza entre dispositivos.</p>
      <p>TSNU: una revisión por fecha, sin horario de guardia. Una fecha pasada sin completar figura como no realizada; durante el día sigue pendiente.</p>
      <p>Verde: completo correcto. Rojo: incidencia o prueba fuera de plazo sin completar. Gris: pendiente. Solo se incluyen las guardias de prueba que hayas abierto.</p>
      <label>Lote<select value={lotFilter} onChange={e=>{setLotFilter(e.target.value);setZoneFilter("");setWarehouseFilter("");}}><option value="">Todos los lotes de prueba</option>{options("lot").map(v=><option key={v}>{v}</option>)}</select></label>
      <label>Supervisión<select value={zoneFilter} onChange={e=>{setZoneFilter(e.target.value);setWarehouseFilter("");}}><option value="">Todas las zonas de prueba</option>{options("zone",rows.filter(r=>!lotFilter||r.lot===lotFilter)).map(v=><option key={v}>{v}</option>)}</select></label>
      <label>Almacén<select value={warehouseFilter} onChange={e=>setWarehouseFilter(e.target.value)}><option value="">Todos los almacenes de prueba</option>{options("warehouse",rows.filter(r=>(!lotFilter||r.lot===lotFilter)&&(!zoneFilter||r.zone===zoneFilter))).map(v=><option key={v}>{v}</option>)}</select></label>
      <label>Desde<input type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label><label>Hasta<input type="date" value={to} onChange={e=>setTo(e.target.value)}/></label>
    </Modal>}
    {notice && <div className="modal-backdrop checklist-notice"><div className="card" role="alert"><h2>Aviso</h2><p>{notice}</p><button className="secondary" onClick={()=>setNotice("")}>Cerrar</button></div></div>}
  </div>;
}
