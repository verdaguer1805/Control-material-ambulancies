import {B1103_PHOTO_DRAFT} from './b1103-photo-draft.mjs';

// Approved visual layout. v2 uses these points; v1 answer keys stay unchanged.
export const B1103_LEFT_GROUPS = [
 [1],[2],[3],[4],[5],[6],[7,8,12,13],[9,10],[11,14],[15,16],[17],[18],
];
const TOP_MARKER_X = {3:55,4:67,5:78,6:90};
export const B1103_GROUPED_PHOTO_PREVIEW = B1103_PHOTO_DRAFT.map(zone => {
 if(zone.id==='lateral-esquerre-exterior')return {...zone,title:'Puerta corredera exterior',previewItems:{
  2:['Botellas de oxígeno de 5 l · 2 unidades','Botellas de oxígeno de 10 l · 2 unidades'],
 }};
 if(zone.id==='zona-posterior')return {...zone,previewItems:{
  1:['Tablero espinal · 1 unidad'],2:['Rampa de asistencia'],
 }};
 if(zone.id==='lateral-dret-cadira')return {...zone,previewItems:{
  1:['Silla + cargador · 1 unidad'],
 }};
 if(zone.id==='lateral-dret-armari')return {...zone,points:zone.points.map(([id,x,y])=>
  [id,id===1?50:[2,3,5].includes(id)?74:x,id===1?14:id===2?32.5:y])};
 if(zone.id!=='lateral-esquerre-interior')return zone;
 return {...zone,points:B1103_LEFT_GROUPS.map((ids,index)=>{
  const points=ids.map(id=>zone.points.find(p=>p[0]===id));
  return [index+1,
   TOP_MARKER_X[index+1] ?? points.reduce((sum,p)=>sum+p[1],0)/points.length,
   points.reduce((sum,p)=>sum+p[2],0)/points.length];
 })};
});
