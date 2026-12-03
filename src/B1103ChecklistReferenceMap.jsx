import React,{useState} from 'react';
import {B1103_PHOTO_DRAFT} from './b1103-photo-draft.mjs';
import {b1103PointKey,B1103_ITEM_LABEL} from './b1103-provisional.mjs';
import './vehicle-audit-map.css';
import './checklist-reference-map.css';

// Persistence remains in the existing TSNU/auditor controller. Read-only by default.
export default function B1103ChecklistReferenceMap({answers={},onChange=null,disabled=false}){
 const [zoneId,setZoneId]=useState(''),[point,setPoint]=useState(null);
 const zone=B1103_PHOTO_DRAFT.find(z=>z.id===zoneId);
 return <div className="audit-view checklist-reference-map">
  <p role="status"><strong>B1103 · Checklist provisional</strong><br/>Material y cantidades definitivas pendientes de confirmar. Cada punto contiene una comprobación provisional; no representa existencias del almacén.</p>
  {!zone?B1103_PHOTO_DRAFT.map(z=><button type="button" className="audit-zone pending" key={z.id} onClick={()=>setZoneId(z.id)}>
   <span>{z.title}<small>{onChange?`${z.points.filter(([id])=>['ok','issue'].includes(answers[b1103PointKey(z,id)])).length}/`:''}{z.points.length} {z.points.length===1?'punto':'puntos'}{onChange?'':' · Solo consulta'}</small></span><span>›</span>
  </button>):<>
   <button type="button" className="secondary" onClick={()=>{setZoneId('');setPoint(null);}}>← Zonas B1103</button>
   <h3>{zone.title}</h3>
   <p>Numeración por fotografía. Pulsa un número para consultar el punto.</p>
   <div className="audit-photo" style={{aspectRatio:zone.ratio,'--photo-ratio':zone.ratio}}>
    <img src={`./checklists/b1103/${zone.id}.png`} alt={zone.title}/>
    {zone.points.map(([id,x,y])=><button type="button" className={`audit-marker ${answers[b1103PointKey(zone,id)]||'pending'}`} key={id}
     style={{left:`${x}%`,top:`${y}%`}} aria-label={`${zone.title} · Punto ${id}`}
     onClick={()=>setPoint(id)}>{id}</button>)}
   </div>
   <details><summary>Ver puntos en lista (también sin fotografía)</summary>{zone.points.map(([id])=><button type="button" className="secondary" key={id} onClick={()=>setPoint(id)}>Punto {id}{answers[b1103PointKey(zone,id)]==='ok'?' · ✓':answers[b1103PointKey(zone,id)]==='issue'?' · ✕':''}</button>)}</details>
  </>}
  {point!==null&&zone&&<div className="audit-backdrop"><section className="audit-sheet" role="dialog" aria-modal="true"
   aria-label={`${zone.title} · Punto ${point}`} onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();setPoint(null);}}}>
   <header><div><small>{zone.title}{onChange?'':' · Solo consulta'}</small><h3>Punto {point}</h3></div>
    <button type="button" autoFocus className="secondary" aria-label="Cerrar punto" onClick={()=>setPoint(null)}>×</button></header>
   <div className="audit-items"><div className="checklist-item"><strong>{B1103_ITEM_LABEL}</strong>{onChange&&<div className="checklist-choices">
    <button type="button" disabled={disabled} aria-label="Pendiente: correcto" aria-pressed={answers[b1103PointKey(zone,point)]==='ok'} className={`checklist-ok ${answers[b1103PointKey(zone,point)]==='ok'?'':'checklist-unselected'}`} onClick={()=>onChange(b1103PointKey(zone,point),'ok')}>✓</button>
    <button type="button" disabled={disabled} aria-label="Pendiente: incidencia" aria-pressed={answers[b1103PointKey(zone,point)]==='issue'} className={`checklist-issue ${answers[b1103PointKey(zone,point)]==='issue'?'':'checklist-unselected'}`} onClick={()=>onChange(b1103PointKey(zone,point),'issue')}>✕</button>
   </div>}</div></div>
   <footer><button type="button" className="primary full" onClick={()=>setPoint(null)}>Volver a la fotografía</button></footer>
  </section></div>}
 </div>;
}
