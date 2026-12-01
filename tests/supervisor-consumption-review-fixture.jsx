import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import SupervisorConsumptionReview from '../src/SupervisorConsumptionReview.jsx';
import '../src/styles.css';

const materials=Object.freeze(Object.fromEntries([['Parches DEA adulto',20],...Array.from({length:35},(_,i)=>[`Material ${String(i+1).padStart(2,'0')} con nombre largo para comprobar ajuste al ancho del móvil`,i+1]),['Material cero',0]]));
const review=Object.freeze({unit:'Material Supervisor · Olot',lot:'Lot 5 · Girona - Alt Maresme',guardCode:'011226',materials});
window.reviewFixture={confirmed:0,cancelled:0,before:JSON.stringify(review)};
function Fixture(){
 const [open,setOpen]=useState(false),[draft,setDraft]=useState('conservar borrador');
 return <main className="container"><label>Material sin enviar<input aria-label="Borrador protegido" value={draft} onChange={event=>setDraft(event.target.value)}/></label>
  <button onClick={()=>setOpen(true)}>Guardar consumo de prueba</button>
  <output>{window.reviewFixture.confirmed} confirmaciones · {window.reviewFixture.cancelled} cancelaciones</output>
  {open&&<SupervisorConsumptionReview review={review} labelMaterial={name=>name}
   onCancel={()=>{window.reviewFixture.cancelled++;window.reviewFixture.after=JSON.stringify(review);setOpen(false);}}
   onConfirm={()=>{window.reviewFixture.confirmed++;window.reviewFixture.after=JSON.stringify(review);setOpen(false);}}/>}
 </main>;
}
createRoot(document.getElementById('root')).render(<Fixture/>);
