import {B1103_PHOTO_DRAFT} from './b1103-photo-draft.mjs';
import {B1103_GROUPED_PHOTO_PREVIEW} from './b1103-photo-grouping-preview.mjs';
import {B1103_ITEM_LABEL,b1103PointKey} from './b1103-provisional.mjs';

export const B1103_CURRENT_VERSION='tsnu-b1103-provisional-v2';
// Missing version means an already-started v1. Never infer v2 from today's date.
export const b1103PhotoZones=version=>version===B1103_CURRENT_VERSION?B1103_GROUPED_PHOTO_PREVIEW:B1103_PHOTO_DRAFT;
export function b1103PointItems(zone,point,version){
 if(version!==B1103_CURRENT_VERSION)return [{key:b1103PointKey(zone,point),label:B1103_ITEM_LABEL}];
 return (zone.previewItems?.[point]||[B1103_ITEM_LABEL]).map(label=>({key:`B1103 v2 · ${zone.title} · Punto ${point} · ${label}`,label}));
}
export const b1103RevisedGroups=()=>b1103PhotoZones(B1103_CURRENT_VERSION).flatMap(zone=>zone.points.map(([point])=>[
 `${zone.title} · Punto ${point}`,b1103PointItems(zone,point,B1103_CURRENT_VERSION).map(item=>item.key),
]));
export function b1103PointStatus(zone,point,version,answers){
 const items=b1103PointItems(zone,point,version);
 if(!items.every(item=>['ok','issue'].includes(answers[item.key])))return 'pending';
 return items.some(item=>answers[item.key]==='issue')?'issue':'ok';
}
