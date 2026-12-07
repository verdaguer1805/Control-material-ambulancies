import React from 'react';
import ChecklistObservation from './ChecklistObservation.jsx';
import './vehicle-audit-map.css';
import './sl-checklist.css';
export default function SlChecklistReview({draft, update, disabled=false}) {
  const groups = [...new Set(draft.catalog.map(item => item.section))];
  const reviewed = draft.catalog.filter(item => ['ok','issue'].includes(draft.answers?.[item.id])).length;
  function answer(id, value) {if(!disabled)update({...draft, answers:{...draft.answers,[id]:value}, confirmedAt:null});}
  return <div className="sl-review">
    <div className="sl-progress" role="status"><strong>{reviewed} de {draft.catalog.length} materiales revisados</strong><progress value={reviewed} max={draft.catalog.length}/></div>
    {groups.map(title => {
      const items=draft.catalog.filter(item=>item.section===title);
      const marked=items.filter(item=>['ok','issue'].includes(draft.answers?.[item.id])).length;
      return <details className="sl-group" key={title}>
        <summary><span>{title}</span><strong>{marked}/{items.length}</strong></summary>
        <div className="sl-group-body">
          <button type="button" className="secondary" disabled={disabled} onClick={()=>{
            const answers={...draft.answers};for(const item of items)if(answers[item.id]!=='issue')answers[item.id]='ok';
            update({...draft,answers,confirmedAt:null});
          }}>✓ Marcar todo correcto</button>
          {items.map(item=><div key={item.id} className={`audit-item ${draft.answers?.[item.id]||'pending'}`}>
            <strong>{item.label}</strong>
            <div className="audit-choices" role="group" aria-label={item.label}>
              <button type="button" className={draft.answers?.[item.id]==='ok'?'yes active':'yes'} title="Correcto" aria-label={`Correcto: ${item.label}`} aria-pressed={draft.answers?.[item.id]==='ok'} disabled={disabled} onClick={()=>answer(item.id,'ok')}>✓</button>
              <button type="button" className={draft.answers?.[item.id]==='issue'?'no active':'no'} title="Incidencia" aria-label={`Incidencia: ${item.label}`} aria-pressed={draft.answers?.[item.id]==='issue'} disabled={disabled} onClick={()=>answer(item.id,'issue')}>✕</button>
            </div>
            {draft.answers?.[item.id]==='issue'&&<ChecklistObservation label={item.label} disabled={disabled} value={draft.notes?.[item.id]||''} onChange={value=>update({...draft,notes:{...draft.notes,[item.id]:value},confirmedAt:null})}/>}
          </div>)}
        </div>
      </details>;
    })}
  </div>;
}
