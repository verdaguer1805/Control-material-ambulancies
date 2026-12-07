import React,{useState} from 'react';
import {B1103_CURRENT_VERSION,b1103PhotoZones,b1103PointItems,b1103PointStatus} from './b1103-revised.mjs';
import './vehicle-audit-map.css';
import ChecklistObservation from './ChecklistObservation.jsx';
import './checklist-reference-map.css';

// Persistence remains in the existing TSNU/auditor controller. Read-only by default.
export default function B1103ChecklistReferenceMap({answers={},onChange=null,notes={},onNoteChange=null,disabled=false,version=B1103_CURRENT_VERSION,photoZones=b1103PhotoZones(version),renderPreviewItem=null}){
 const [zoneId,setZoneId]=useState(''),[point,setPoint]=useState(null);
 const zone=photoZones.find(z=>z.id===zoneId);
 return <div className="audit-view checklist-reference-map">
  <p role="status"><strong>B1103 · Checklist provisional</strong><br/>Material y cantidades definitivas pendientes de confirmar en los puntos indicados como «Pendiente». Esta revisión no modifica existencias del almacén.</p>
  {!zone?photoZones.map(z=><button type="button" className="audit-zone pending" key={z.id} onClick={()=>setZoneId(z.id)}>
   <span>{z.title}<small>{onChange?`${z.points.filter(([id])=>b1103PointStatus(z,id,version,answers)!=='pending').length}/`:''}{z.points.length} {z.points.length===1?'punto':'puntos'}{onChange?'':' · Solo consulta'}</small></span><span>›</span>
  </button>):<>
   <button type="button" className="secondary" onClick={()=>{setZoneId('');setPoint(null);}}>← Zonas B1103</button>
   <h3>{zone.title}</h3>
   <p>Numeración por fotografía. Pulsa un número para consultar el punto.</p>
   <div className="audit-photo" style={{aspectRatio:zone.ratio,'--photo-ratio':zone.ratio}}>
    <img src={`./checklists/b1103/${zone.id}.png`} alt={zone.title}/>
    {zone.points.map(([id,x,y])=><button type="button" className={`audit-marker ${b1103PointStatus(zone,id,version,answers)}`} key={id}
     style={{left:`${x}%`,top:`${y}%`}} aria-label={`${zone.title} · Punto ${id}`}
     onClick={()=>setPoint(id)}>{id}</button>)}
   </div>
   <details><summary>Ver puntos en lista (también sin fotografía)</summary>{zone.points.map(([id])=><button type="button" className="secondary" key={id} onClick={()=>setPoint(id)}>Punto {id}{b1103PointStatus(zone,id,version,answers)==='ok'?' · ✓':b1103PointStatus(zone,id,version,answers)==='issue'?' · ✕':''}</button>)}</details>
  </>}
  {point!==null&&zone&&<div className="audit-backdrop"><section className="audit-sheet" role="dialog" aria-modal="true"
   aria-label={`${zone.title} · Punto ${point}`} onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();setPoint(null);}}}>
   <header><div><small>{zone.title}{onChange?'':' · Solo consulta'}</small><h3>Punto {point}</h3></div>
    <button type="button" autoFocus className="secondary" aria-label="Cerrar punto" onClick={()=>setPoint(null)}>×</button></header>
   <div className="audit-items">{b1103PointItems(zone,point,version).map(({key,label})=><div className="checklist-item" key={key}>
    {(!onChange&&renderPreviewItem?renderPreviewItem(label,zone,point):null)??<strong>{label}</strong>}{onChange&&<div className="checklist-choices">
     <button type="button" disabled={disabled} title="Correcto" aria-label={`${label}: correcto`} aria-pressed={answers[key]==='ok'} style={label==='Rampa de asistencia'?{width:'auto',padding:'12px 18px'}:undefined} className={`checklist-ok ${answers[key]==='ok'?'':'checklist-unselected'}`} onClick={()=>onChange(key,'ok')}>✓{label==='Rampa de asistencia'?' Correcto':''}</button>
     <button type="button" disabled={disabled} title="Incidencia" aria-label={`${label}: incidencia`} aria-pressed={answers[key]==='issue'} style={label==='Rampa de asistencia'?{width:'auto',padding:'12px 18px'}:undefined} className={`checklist-issue ${answers[key]==='issue'?'':'checklist-unselected'}`} onClick={()=>onChange(key,'issue')}>✕{label==='Rampa de asistencia'?' Incidencia':''}</button>
    </div>}{onNoteChange&&answers[key]==='issue'&&<ChecklistObservation label={`${zone.title} · Punto ${point} · ${label}`} value={notes[key]||''} disabled={disabled} onChange={value=>onNoteChange(key,value)}/>}</div>)}</div>
   <footer><button type="button" className="primary full" onClick={()=>setPoint(null)}>Volver a la fotografía</button></footer>
  </section></div>}
 </div>;
}
