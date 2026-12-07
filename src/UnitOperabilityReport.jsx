import React,{useState,useEffect,useRef} from 'react';
import {supabase,ensureAnonymousSession} from './supabase.js';
import {saveAs} from 'file-saver';
import {madridDateTime} from './report-datetime.mjs';
import {collectInoperabilityReport,inoperabilityWorkbook,reportScopeValid} from './inoperability-report-download.mjs';
import {withRequestDeadline} from '../public/checklists/request-deadline.js';
import {canReadInoperability} from './admin-report-access.mjs';
export default function UnitOperabilityReport({access,lots,transport,open:controlledOpen,onClose}){
  const [internalOpen,setInternalOpen]=useState(false),[lot,setLot]=useState(''),[zone,setZone]=useState(access?.zone||''),[from,setFrom]=useState(()=>madridDateTime(new Date()).date),[to,setTo]=useState(()=>madridDateTime(new Date()).date),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
  const controlled=typeof controlledOpen==='boolean',open=controlled?controlledOpen:internalOpen;
  const [scope,setScope]=useState(null),[scopeLoading,setScopeLoading]=useState(false);
  const attempt=useRef(0);
  const accessKey=JSON.stringify(access);
  async function rpc(name,args){
    try{return await withRequestDeadline(async signal=>{
      if(transport)return transport(name,args);
      await ensureAnonymousSession();
      if(signal.aborted)throw new Error('CHECKLIST_REQUEST_TIMEOUT');
      const result=await supabase.rpc(name,args).abortSignal(signal);
      if(result.error)throw result.error;return result.data;
    });}catch(error){
      if(error.message==='CHECKLIST_REQUEST_TIMEOUT')throw new Error('La consulta ha tardado demasiado. Puedes cerrar o volver a intentarlo.');
      throw error;
    }
  }
  useEffect(()=>{
    const token=++attempt.current;
    setScope(null);setMessage('');setBusy(false);
    if(!open||!canReadInoperability(access))return;
    setScopeLoading(true);
    rpc('get_unit_inoperability_report_scope').then(value=>{
      if(token!==attempt.current)return;
      if(!reportScopeValid(value))throw new Error('No se ha podido validar el permiso del informe.');
      setScope(value);setLot(value.lot||'');setZone(value.zone||'');
    }).catch(error=>{if(token===attempt.current)setMessage(error.message||'No se ha podido comprobar el permiso. Cierra y vuelve a abrir el informe.');})
      .finally(()=>{if(token===attempt.current)setScopeLoading(false);});
    return ()=>{++attempt.current;};
  },[open,accessKey,transport]);
  const close=()=>controlled?onClose?.():setInternalOpen(false);
  if(!canReadInoperability(access))return null;
  const allowedLots=scope?.lot?[scope.lot]:Object.keys(lots);
  const zones=scope?.role==='supervisor'?[scope.zone]:Object.keys(lots[lot]||{});
  async function download(){
    if(busy||!scope)return;
    const token=attempt.current;
    setBusy(true);setMessage('');
    try{
      if(!allowedLots.includes(lot)||(zone&&!zones.includes(zone)))throw new Error('Selecciona lote, zona y un período válido.');
      const records=await collectInoperabilityReport({rpc:(name,args)=>{
        if(token!==attempt.current)throw new Error('Consulta cancelada.');
        return rpc(name,args);
      },scope,lot,zone,from,to});
      if(token!==attempt.current)return;
      if(!records.length)throw new Error('No hay inoperatividades registradas en este período y ámbito.');
      const XLSX=await import('xlsx-js-style');
      if(token!==attempt.current)return;
      const book=inoperabilityWorkbook(XLSX,records);
      saveAs(new Blob([XLSX.write(book,{bookType:'xlsx',type:'array'})],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),`inoperatividades_${from}_${to}.xlsx`);
      setMessage(`Informe preparado: ${records.length} ${records.length===1?'registro':'registros'} en una sola hoja.`);
    }catch(error){if(token===attempt.current)setMessage(/PGRST202|does not exist/.test(String(error?.message||''))?'Los informes de inoperatividad todavía no están activados en el servidor.':error.message||'No se ha podido obtener el informe.');}
    finally{if(token===attempt.current)setBusy(false);}
  }
  if(controlled&&!open)return null;
  const content=<>
    <h2>Informe de inoperatividades</h2><p>Unidad, vehículo y matrícula conservados tal como eran en cada comunicación. Población según el catálogo actual de unidades.</p>
    <p>{scopeLoading?'Comprobando permisos…':scope?.role==='supervisor'?`Solo tu zona: ${scope.zone}.`:scope?'Todas las zonas del lote seleccionado, juntas en una sola hoja.':''}</p>
    <label>Lote<select value={lot} disabled={busy||!scope||!!scope.lot} onChange={e=>{setLot(e.target.value);setZone('');}}><option value="">Selecciona...</option>{allowedLots.map(value=><option key={value}>{value}</option>)}</select></label>
    <label>Zona<select value={zone} disabled={busy||!scope||scope.role==='supervisor'} onChange={e=>setZone(e.target.value)}>{scope?.role!=='supervisor'&&<option value="">Todas las zonas</option>}{zones.map(value=><option key={value}>{value}</option>)}</select></label>
    <label>Desde<input type="date" value={from} disabled={busy} onChange={e=>setFrom(e.target.value)}/></label><label>Hasta<input type="date" value={to} disabled={busy} onChange={e=>setTo(e.target.value)}/></label>
    <button className="primary" onClick={download} disabled={busy||!scope||!lot}>{busy?'Preparando...':'Descargar informe de inoperatividades'}</button>{message&&<p role="status">{message}</p>}
  </>;
  return controlled?<div className="modal-backdrop"><section className="card export-modal inoperability-report-modal" role="dialog" aria-modal="true" aria-label="Informe de inoperatividades">{content}<button className="secondary full" onClick={close} style={{marginTop:12}}>Cerrar</button></section></div>:<section className="card"><button className="secondary" onClick={()=>setInternalOpen(!open)}>{open?'Cerrar inoperatividades':'Inoperatividades · Informe'}</button>{open&&content}</section>;
}
