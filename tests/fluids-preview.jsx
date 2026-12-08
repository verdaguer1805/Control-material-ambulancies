import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import {BP_ITEMS,BP_ITEMS_V1,restoreBpDraft} from '../src/bp-operational.mjs';
import BpChecklistMap from '../src/BpChecklistMap.jsx';
import {writeSvbVehicleAssignment} from '../public/checklists/svb-vehicle-assignment.js';
import {pinSvbTemplate,pinSvbRightVersion} from '../public/checklists/svb-template.js';
import {pinSvbFrontVersion,SVB_FRONT_WALL_V1} from '../public/checklists/svb-front-wall-data.js';
import '../src/styles.css';
function Preview(){
 const [bp,setBp]=useState(null);
 const update=next=>{localStorage.setItem('fluids-local-bp',JSON.stringify(next));setBp(next);};
 function openSvb(type,old=false){
  const c={unit:`GLOCAL-${old?'OLD':type==='SVB'?'NEW':'4X4'}`,lot:'LOTE LOCAL',zone:'ZONA LOCAL',guardCode:'FLUIDS-LOCAL',checklist:'SVB',svbVariant:type};
  localStorage.setItem('cma_svb_checklist_context_v1',JSON.stringify(c));writeSvbVehicleAssignment(localStorage,c.unit,'9999');pinSvbTemplate(localStorage,c,'9999');pinSvbRightVersion(localStorage,c,'9999');
  const key=`cma_svb_front_wall_mobile_test_v1:${c.unit}:${c.guardCode}:9999`;
  if(old&&localStorage.getItem(key)===null)localStorage.setItem(key,JSON.stringify({7:Object.fromEntries(SVB_FRONT_WALL_V1.find(s=>s.id===7).items.map(i=>[i,'ok']))}));
  pinSvbFrontVersion(localStorage,c,'9999');location.assign('/svb-front-preview.html?local=1');
 }
 function openBp(old){const catalog=old?BP_ITEMS_V1:BP_ITEMS;update({catalog,answers:old?{'bp-item-67':'ok','bp-item-248':'issue'}:{},notes:old?{'bp-item-248':'Falta 1'}:{}});}
 return <main className="card" style={{maxWidth:760,margin:'20px auto'}}><h1>Cantidades · Prueba local</h1><p style={{background:'#ffdc45',padding:12}}>Solo prueba local. No envía datos ni modifica producción.</p>
 <p>SVB / SVB 4x4: cajón 7, 2 kits de venoclisis y 2 sueros; cajón 8, 2 sueros. BP: 2 kits y 4 sueros en su ubicación actual.</p>
 <button className="primary" onClick={()=>openSvb('SVB')}>SVB nueva</button> <button className="primary" onClick={()=>openSvb('SVB 4x4')}>SVB 4x4 nueva</button> <button className="secondary" onClick={()=>openSvb('SVB',true)}>SVB empezada · conservar</button>
 <hr/><button className="primary" onClick={()=>openBp(false)}>BP nueva</button> <button className="secondary" onClick={()=>openBp(true)}>BP empezada · conservar</button> <button className="secondary" onClick={()=>setBp(restoreBpDraft(JSON.parse(localStorage.getItem('fluids-local-bp'))))}>Reabrir BP guardada</button>
 {bp&&<BpChecklistMap draft={bp} update={update}/>}
 </main>;
}
createRoot(document.getElementById('root')).render(<Preview/>);
