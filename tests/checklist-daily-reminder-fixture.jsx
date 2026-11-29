import React,{useEffect,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import ChecklistDailyReminder from '../src/ChecklistDailyReminder.jsx';
import * as reminder from '../public/checklists/checklist-daily-reminder.js';
import {beginChecklistAttempt,failChecklistAttempt,confirmChecklistAttempt,showChecklistPendingDialog} from '../public/checklists/checklist-pending.js';

// Isolated local fixture: no App, Supabase, authentication or transport imports.
const initial=window.__dailyReminderInitial||{};
const defaults={lot:'Lot 5 · Girona - Alt Maresme',zone:'Olot',unit:'G450',service:'TSU',checklist:'SVB',shift:'07:00',authorized:true};
const draftKey='fixture-consumption-draft';
function readDraft(){try{return localStorage.getItem(draftKey)||'3';}catch{return '3';}}

function Fixture(){
  const [configuration,setConfiguration]=useState({...defaults,...initial.config});
  const [tick,setTick]=useState(0),[blocked,setBlocked]=useState(Boolean(initial.blocked));
  const [bpActive,setBpActive]=useState(Boolean(initial.bpActive));
  const [customOpen,setCustomOpen]=useState(false),[clicks,setClicks]=useState(0);
  const [quantity,setQuantity]=useState(readDraft),busy=useRef(false),native=useRef(null),attempt=useRef(null);
  const current=useRef(configuration);current.current=configuration;
  const refresh=()=>setTick(value=>value+1);
  useEffect(()=>{
    window.__dailyReminderFixture={
      refresh,
      configure:patch=>setConfiguration(value=>({...value,...patch})),
      setBlocked,
      setBusy:value=>{busy.current=Boolean(value);refresh();},
      setBpActive:value=>{setBpActive(Boolean(value));refresh();},
      custom:value=>{setCustomOpen(Boolean(value));refresh();},
      native:value=>{if(value)native.current.showModal();else native.current.close();refresh();},
      scope:()=>reminder.dailyReminderScope({role:'unit',...current.current},new Date()),
      receipt:timestamp=>{
        const scope=reminder.dailyReminderScope({...current.current,role:'unit'},new Date());
        const result=reminder.rememberDailyReminderReceipt(localStorage,scope,timestamp);
        refresh();return result;
      },
      failedSend:()=>{
        const scope=reminder.dailyReminderScope({...current.current,role:'unit'},new Date());
        attempt.current=beginChecklistAttempt(localStorage,{...scope,vehicle:'5439'});
        failChecklistAttempt(localStorage,attempt.current,new TypeError('Failed to fetch'));
        showChecklistPendingDialog('El servidor todavía no ha confirmado el checklist.');refresh();
      },
      confirmSend:timestamp=>{
        const result=confirmChecklistAttempt(localStorage,attempt.current,timestamp);refresh();return result;
      },
      helperExports:Object.keys(reminder),
    };
    return()=>{delete window.__dailyReminderFixture;};
  },[]);
  const updateQuantity=event=>{
    setQuantity(event.target.value);
    try{localStorage.setItem(draftKey,event.target.value);}catch{}
  };
  return <main style={{maxWidth:520,margin:'0 auto',padding:16,fontFamily:'Arial,sans-serif',color:'#16323a'}}>
    <header style={{background:'#e92235',color:'#fff',padding:18,borderRadius:14}}>
      <h1 style={{fontSize:25,margin:'0 0 10px'}}>Control de material</h1>
      <strong>{configuration.unit}</strong><p>{configuration.lot} · {configuration.zone}</p>
    </header>
    <p data-fixture-config>{configuration.service} · {configuration.checklist} · {configuration.shift}</p>
    <section style={{padding:18,border:'1px solid #d4e2e5',borderRadius:14}}>
      <h2 style={{fontSize:21}}>Material retirado</h2>
      <label htmlFor="fixture-quantity">Gasas · Cantidad</label>
      <input id="fixture-quantity" type="text" inputMode="numeric" value={quantity} onChange={updateQuantity}
        style={{display:'block',boxSizing:'border-box',width:'100%',padding:14,margin:'12px 0',borderRadius:10,border:'1px solid #9bbbc2'}}/>
      <button type="button" onClick={()=>setClicks(value=>value+1)} style={{padding:14,border:0,borderRadius:10}}>Comprobar pantalla</button>
      <output aria-label="Acciones de prueba">{clicks}</output>
    </section>
    <section data-checklist-active={bpActive?'true':'false'} hidden={!bpActive}>Checklist BP abierto</section>
    {customOpen&&<div className="audit-backdrop" style={{position:'fixed',inset:0,background:'#0008',zIndex:20,padding:24}}>
      <section role="dialog" aria-modal="true" aria-label="Incidencia prioritaria" style={{background:'#fff',padding:20,marginTop:80}}>
        <h2>Incidencia prioritaria</h2><button onClick={()=>{setCustomOpen(false);refresh();}}>Cerrar incidencia</button>
      </section>
    </div>}
    <dialog ref={native} aria-label="Confirmación prioritaria"><p>Confirma antes de continuar.</p><button onClick={()=>{native.current.close();refresh();}}>Cerrar confirmación</button></dialog>
    <ChecklistDailyReminder {...configuration} blocked={blocked} isBusy={()=>busy.current} tick={tick}/>
  </main>;
}
createRoot(document.getElementById('root')).render(<Fixture/>);
