import React,{useEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import UnitOperability from '../src/UnitOperability.jsx';
import ChecklistDailyReminder from '../src/ChecklistDailyReminder.jsx';
import {operabilityKey} from '../src/unit-operability.mjs';

// Real operability UI + reminder, with an injected local-only fake transport.
const lot='Lot 5 · Girona - Alt Maresme',unit='G450',zone='Olot';
const serverKey='fixture-operability-server',modeKey='fixture-operability-mode',callsKey='fixture-operability-calls';
const initial=window.__operabilityInitial||{};
if(!localStorage.getItem(serverKey))localStorage.setItem(serverKey,JSON.stringify({active:initial.active||null,history:[],applied:[]}));
if(!localStorage.getItem(modeKey))localStorage.setItem(modeKey,'online');
const read=()=>JSON.parse(localStorage.getItem(serverKey));
const calls=()=>JSON.parse(localStorage.getItem(callsKey)||'[]');
let held=[];
const status=()=>({verified:true,lot,unit,zone,active:read().active,vehicles:[{vehicle:'5439'}]});
async function transport(name,args){
  localStorage.setItem(callsKey,JSON.stringify([...calls(),{name,args:structuredClone(args)}]));
  if(localStorage.getItem(modeKey)==='offline')throw new TypeError('Failed to fetch');
  if(args.p_expected_lot!==lot||args.p_expected_unit!==unit)throw new Error('OPERABILITY_SCOPE_CHANGED');
  if(name==='get_my_unit_operability')return status();
  if(name==='get_my_unit_operability_status'){const {vehicles,...snapshot}=status();return snapshot;}
  if(name==='get_my_operability_vehicle')return {verified:true,lot,vehicle:args.p_vehicle,plate:'TEST123'};
  if(localStorage.getItem(modeKey)==='hold')await new Promise(resolve=>held.push(resolve));
  const server=read(),operationId=args.p_operation_id||args.p_id;
  if(server.applied.includes(operationId))return status();
  if(name==='start_my_unit_inoperability_v2'){
    server.active={id:args.p_id,lot,unit,zone,vehicle:args.p_vehicle,started_at:args.p_started_at,reason:args.p_reason,
      has_patient:args.p_has_patient,external_incident_id:args.p_external_incident_id,description:args.p_description,justification:args.p_justification};
  }else if(name==='close_my_unit_inoperability'){
    if(server.active?.id!==args.p_id)throw new Error('TEST_WRONG_INCIDENT');
    server.history.push({...server.active,ended_at:args.p_ended_at,resolution:args.p_resolution});server.active=null;
  }else throw new Error('TEST_UNEXPECTED_RPC:'+name);
  server.applied.push(operationId);localStorage.setItem(serverKey,JSON.stringify(server));return status();
}

function Fixture(){
  const [tick,setTick]=useState(0),[quantity,setQuantity]=useState(()=>localStorage.getItem('fixture-consumption-draft')||'9');
  useEffect(()=>{
    window.__operabilityFixture={
      refresh:()=>setTick(value=>value+1),
      mode:value=>localStorage.setItem(modeKey,value),
      release:()=>{localStorage.setItem(modeKey,'online');held.splice(0).forEach(resolve=>resolve());},
      server:read,calls,
      queue:()=>JSON.parse(localStorage.getItem(operabilityKey(lot,unit))||'null'),
      held:()=>held.length,
    };
    return()=>{delete window.__operabilityFixture;};
  },[]);
  return <main style={{maxWidth:520,margin:'0 auto',padding:16,fontFamily:'Arial,sans-serif',color:'#16323a'}}>
    <header style={{background:'#df2335',color:'#fff',padding:16,borderRadius:12}}><h1 style={{fontSize:24}}>Control de material</h1>
      <UnitOperability lot={lot} unit={unit} service="TSU" authorized initialVehicle="5439" transport={transport}/>
    </header>
    <section><h2>Material retirado</h2><label>Gasas · Cantidad<input aria-label="Consumo de gasas" value={quantity} onChange={event=>{setQuantity(event.target.value);localStorage.setItem('fixture-consumption-draft',event.target.value);}}/></label></section>
    <ChecklistDailyReminder lot={lot} zone={zone} unit={unit} service="TSU" checklist="SVB" shift="07:00" authorized tick={tick}/>
  </main>;
}
createRoot(document.getElementById('root')).render(<Fixture/>);
