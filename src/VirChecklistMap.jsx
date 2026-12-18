import React,{Fragment,useState} from 'react';
import ChecklistObservation from './ChecklistObservation.jsx';
import {VIR_SECTIONS,virPointItems,setVirItem} from './vir-checklist.mjs';
import './vehicle-audit-map.css';

// The VIR photographs already contain the grey numbered points.  The
// transparent pending markers below only provide the touch targets; green and
// red markers are painted over the same points after the technician answers.
export const VIR_PHOTO_LAYOUT={
  posterior:{sectionId:'parte-posterior',title:'Parte posterior',image:'vir/01-parte-posterior-punts-grisos.png',ratio:'941 / 1672',positions:{1:[16,35],2:[38,35],3:[60,35],4:[82,35],5:[17,64],6:[41,64],7:[73,64],8:[14,49]}},
  sillon:{sectionId:'detras-sillon-asistencial',title:'Detrás del sillón asistencial',image:'vir/02-detras-sillon-asistencial-punt-gris.png',ratio:'1672 / 941',positions:{1:[54,40]}},
  // The grey refrigerator point in the source photo is at 29% x / 38% y.
  // Keep the touch target over the printed point so it opens reliably on phones.
  asistencial:{sectionId:'parte-asistencial',title:'Parte asistencial',image:'vir/03-parte-asistencial-punt-gris.png',ratio:'941 / 1672',positions:{1:[29,38]}},
};

const CABINA_ID='cabina-conduccion';
const entries=()=>[...Object.entries(VIR_PHOTO_LAYOUT),['cabina',{sectionId:CABINA_ID,title:'Cabina de conducción'}]];
const sectionFor=(zone)=>{
  const entry=entries().find(([id])=>id===zone);
  return entry?VIR_SECTIONS.find(section=>section.id===entry[1].sectionId):null;
};
const sectionItems=section=>(section?.points||[]).flatMap(virPointItems);
const pointFor=(section,id)=>section?.points.find(point=>String(point.number)===String(id));
export function virChecklistStatus(answers,items){
  const values=(items||[]).map(item=>answers?.[item.id]||'');
  return !values.length||values.some(value=>!['ok','issue'].includes(value))?'pending':values.includes('issue')?'issue':'ok';
}
export function virZoneStatus(draft,zone){return virChecklistStatus(draft?.answers,sectionItems(sectionFor(zone)));}

export default function VirChecklistMap({draft,update,busy=false,offlineReview=false}){
  const [zone,setZone]=useState(null),[point,setPoint]=useState(null);
  const locked=busy||Boolean(draft?.confirmedAt);
  const selectedSection=sectionFor(zone);
  const selectedPoint=pointFor(selectedSection,point);

  function mark(item,value,note=draft?.notes?.[item.id]||''){
    if(locked)return;
    update(setVirItem(draft,item.id,value,note));
  }
  function markAll(items){
    if(locked)return;
    let next={...draft,answers:{...(draft.answers||{})},confirmedAt:null};
    for(const item of items)if(next.answers[item.id]!=='issue')next=setVirItem(next,item.id,'ok',next.notes?.[item.id]||'');
    update(next);
  }
  const row=item=>{
    const answer=draft?.answers?.[item.id]||'';
    return <div className={`audit-item ${answer||'pending'}`} key={item.id}>
      <strong>{item.label}</strong>
      <div className="audit-choices">
        <button type="button" className={`yes ${item.choices?.length?'choice-text':''} ${answer==='ok'?'active':''}`} disabled={locked} aria-label={`${item.choices?.[0]||'Correcto'}: ${item.label}`} onClick={()=>mark(item,'ok')}>{item.choices?.[0]||'✓'}</button>
        <button type="button" className={`no ${item.choices?.length?'choice-text':''} ${answer==='issue'?'active':''}`} disabled={locked} aria-label={`${item.choices?.[1]||'Incidencia'}: ${item.label}`} onClick={()=>mark(item,'issue')}>{item.choices?.[1]||'✕'}</button>
      </div>
      {answer==='issue'&&<ChecklistObservation label={item.label} disabled={locked} value={draft?.notes?.[item.id]||''} onChange={value=>mark(item,'issue',value)}/>} 
    </div>;
  };
  const pointItems=selectedPoint?virPointItems(selectedPoint):[];
  const renderPoint=selectedPoint=><>
    {selectedPoint.materials.map((material,index)=><Fragment key={material.id}>
      {material.subgroups?.length>0&&<h4 className="vir-subgroup-title">Bolsillos del Schiller</h4>}
      {index>0&&selectedPoint.materials[index-1].subgroups?.length>0&&<h4 className="vir-external-title">Materiales bajo el compartimento {selectedPoint.number}</h4>}
      {row(material)}
      {material.subgroups?.map(group=><div key={group.id}>
        <h4>{group.title}</h4>
        {group.materials.map(row)}
      </div>)}
    </Fragment>)}
  </>;

  if(!zone)return <div className="audit-view vir-audit-view">
    <h3>Selecciona una zona</h3>
    <div>{entries().map(([id,layout])=>{
      const state=virZoneStatus(draft,id);
      return <button type="button" key={id} className={`audit-zone ${state}`} onClick={()=>{setZone(id);setPoint(null);}}>
        <span className="audit-dot"/><span><strong>{layout.title}</strong><small>{state==='pending'?'Revisar zona':state==='issue'?'Zona con incidencia':'Zona revisada'}</small></span><span>›</span>
      </button>;
    })}</div>
  </div>;

  const layout=entries().find(([id])=>id===zone)?.[1];
  const isCabina=zone==='cabina';
  return <div className="audit-view vir-audit-view">
    <button type="button" className="secondary" onClick={()=>{setZone(null);setPoint(null);}}>← Zonas del checklist</button>
    <h3>{layout.title}</h3>
    <p className="small">Gris: pendiente · Verde: correcto · Rojo: incidencia</p>
    {offlineReview&&<p role="status">Modo local · Las marcas se guardan en este móvil y quedan pendientes de envío.</p>}
    {isCabina?<div className="audit-items"><button type="button" className="secondary full" disabled={locked} onClick={()=>markAll(sectionItems(selectedSection))}>✓ Marcar todo correcto</button>{selectedSection.points.flatMap(point=>point.materials).map(row)}</div>:<div className="audit-photo" style={{aspectRatio:layout.ratio}}>
      <img src={`./checklists/${layout.image}`} alt={layout.title}/>
      {Object.entries(layout.positions).map(([id,position])=>{
        const point=pointFor(selectedSection,id),state=virChecklistStatus(draft?.answers,point?virPointItems(point):[]);
        return <button type="button" key={id} className={`audit-marker vir-marker ${state}`} style={{left:`${position[0]}%`,top:`${position[1]}%`}} aria-label={`${layout.title} · Compartimento ${id}`} onClick={()=>setPoint(id)}>{id}</button>;
      })}
    </div>}
    {!isCabina&&selectedPoint&&<div className="audit-backdrop">
      <section className="audit-sheet" role="dialog" aria-modal="true" aria-label={`${layout.title} · Compartimento ${point}`}>
        <header><div><small>{layout.title}</small><h3>Compartimento {point}</h3></div><button type="button" className="secondary" aria-label="Cerrar compartimento" onClick={()=>setPoint(null)}>×</button></header>
        <div className="audit-items"><button type="button" className="secondary full" disabled={locked} onClick={()=>markAll(pointItems)}>✓ Marcar todo correcto</button>{renderPoint(selectedPoint)}</div>
        <footer><button type="button" className="primary full" onClick={()=>setPoint(null)}>Volver a la fotografía</button></footer>
      </section>
    </div>}
  </div>;
}
