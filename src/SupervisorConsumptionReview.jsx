import React,{useEffect,useRef,useState} from 'react';
import './supervisor-consumption-review.css';

// Review only. The caller owns persistence, authorization and server submission.
export default function SupervisorConsumptionReview({review,labelMaterial=value=>value,onCancel,onConfirm}){
 const dialog=useRef(null),finished=useRef(false),[fallback,setFallback]=useState(false);
 const materials=Object.entries(review?.materials||{}).filter(([,quantity])=>Number.isFinite(Number(quantity))&&Number(quantity)>0);
 const finish=confirmed=>{
  if(finished.current)return;
  finished.current=true;
  if(confirmed)onConfirm();else onCancel();
 };
 useEffect(()=>{
  const node=dialog.current;finished.current=false;
  try{if(!node.open)node.showModal();}
  catch{node.setAttribute('open','');setFallback(true);node.querySelector('button')?.focus();}
  return()=>{if(node.open){if(typeof node.close==='function')node.close();else node.removeAttribute('open');}};
 },[review]);
 return <>
  {fallback&&<div className="supervisor-consumption-review-backdrop" aria-hidden="true"/>}
  <dialog ref={dialog} className="card export-modal supervisor-consumption-review" aria-modal="true" aria-labelledby="supervisor-consumption-review-title" aria-describedby="supervisor-consumption-review-description"
   onCancel={event=>{event.preventDefault();finish(false);}} onKeyDown={event=>{if(fallback&&event.key==='Escape'){event.preventDefault();finish(false);}}}>
   <header><h2 id="supervisor-consumption-review-title">Revisar consumo</h2>
    <p id="supervisor-consumption-review-description">Comprueba el material y las cantidades antes de enviarlo.</p>
    <p className="supervisor-consumption-review-scope"><strong>{review?.unitLabel||review?.unit}</strong><br/>{review?.lot}<br/>Guardia: {review?.guardCode}</p>
   </header>
   <div className="supervisor-consumption-review-items" tabIndex={0} aria-label="Material que se enviará">
    {materials.length?<ul>{materials.map(([material,quantity])=><li key={material}><span>{labelMaterial(material)}</span><strong aria-label={`Cantidad: ${quantity}`}>{quantity}</strong></li>)}</ul>:<p>No hay material seleccionado.</p>}
   </div>
   <footer><button type="button" className="secondary full" autoFocus onClick={()=>finish(false)}>Volver a revisar</button>
    <button type="button" className="primary full" disabled={!materials.length} onClick={()=>finish(true)}>Confirmar envío</button></footer>
  </dialog>
 </>;
}
