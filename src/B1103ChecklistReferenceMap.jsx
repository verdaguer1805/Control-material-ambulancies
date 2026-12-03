import React,{useState} from 'react';
import {B1103_PHOTO_DRAFT} from './b1103-photo-draft.mjs';
import './vehicle-audit-map.css';
import './checklist-reference-map.css';

// Read-only draft: never creates a shift, audit, answer or server request.
export default function B1103ChecklistReferenceMap(){
 const [zoneId,setZoneId]=useState(''),[point,setPoint]=useState(null);
 const zone=B1103_PHOTO_DRAFT.find(z=>z.id===zoneId);
 return <div className="audit-view checklist-reference-map">
  <p role="status"><strong>B1103 · Checklist pendiente</strong><br/>Fotografías en revisión. Material y cantidades pendientes de confirmar.</p>
  {!zone?B1103_PHOTO_DRAFT.map(z=><button type="button" className="audit-zone pending" key={z.id} onClick={()=>setZoneId(z.id)}>
   <span>{z.title}<small>{z.points.length} {z.points.length===1?'punto':'puntos'} · Solo consulta</small></span><span>›</span>
  </button>):<>
   <button type="button" className="secondary" onClick={()=>{setZoneId('');setPoint(null);}}>← Zonas B1103</button>
   <h3>{zone.title}</h3>
   <p>Numeración por fotografía. Pulsa un número para consultar el punto.</p>
   <div className="audit-photo" style={{aspectRatio:zone.ratio,'--photo-ratio':zone.ratio}}>
    <img src={`./checklists/b1103/${zone.id}.png`} alt={zone.title}/>
    {zone.points.map(([id,x,y])=><button type="button" className="audit-marker pending" key={id}
     style={{left:`${x}%`,top:`${y}%`}} aria-label={`${zone.title} · Punto ${id}`}
     onClick={()=>setPoint(id)}>{id}</button>)}
   </div>
  </>}
  {point!==null&&zone&&<div className="audit-backdrop"><section className="audit-sheet" role="dialog" aria-modal="true"
   aria-label={`${zone.title} · Punto ${point}`} onKeyDown={e=>{if(e.key==='Escape')setPoint(null);}}>
   <header><div><small>{zone.title} · Solo consulta</small><h3>Punto {point}</h3></div>
    <button type="button" autoFocus className="secondary" aria-label="Cerrar punto" onClick={()=>setPoint(null)}>×</button></header>
   <div className="audit-items"><p>Material y cantidades pendientes de confirmar.</p></div>
   <footer><button type="button" className="primary full" onClick={()=>setPoint(null)}>Volver a la fotografía</button></footer>
  </section></div>}
 </div>;
}
