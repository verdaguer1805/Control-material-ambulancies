import { tsnuChecklistGroups, tsnuChecklistItemLabel } from './tsnu-checklist-catalog.mjs';
import {isB1103Checklist} from './b1103-provisional.mjs';
import {B1103_CURRENT_VERSION} from './b1103-revised.mjs';
import { SVB_LEFT_WALL_SECTIONS } from './svb-left-wall-data.mjs';
import { SVB_FRONT_WALL_SECTIONS } from './svb-front-wall-data.mjs';
import { SVB_RIGHT_ZONE_SECTIONS } from './svb-right-zone-data.mjs';
import { SVB_CABIN_ITEMS } from './svb-cabin-data.mjs';
import { SVB_DOOR_SECTIONS } from './svb-door-data.mjs';
import {BP_ITEMS} from './bp-operational.mjs';
import {SL_ITEMS} from './sl-checklist.mjs';
import {VIR_SECTIONS,virPointItems} from './vir-checklist.mjs';
import {isSvbChecklist,svbRightSections} from '../public/checklists/svb-template.js';

import {isSvbKitSeal} from '../public/checklists/svb-kit-seals.js';

export const AUDIT_TYPES = ['TSNU', 'SVB', 'SVB 4x4', 'Polivalente', 'Logística', 'VIR'];
export const AUDIT_STORAGE_KEY = 'cma_supervisor_vehicle_audits_v1';
export const normalizeAuditVehicle = value => String(value || '').trim().toUpperCase();
export const validAuditVehicle = value => /^[A-Z0-9][A-Z0-9-]{2,19}$/.test(normalizeAuditVehicle(value));
export const validTsnuAuditVehicle = value => isB1103Checklist(value) || /^(?:VL|KB|KE|K|T)[0-9]+$/.test(normalizeAuditVehicle(value)) && validAuditVehicle(value);
export function auditStartError(type, vehicle) {
  if (type === 'TSNU' && !validTsnuAuditVehicle(vehicle)) return 'Introduce el indicativo completo, empezando por T, K, KE, KB o VL y seguido de números. No introduzcas solo números.';
  if (!validAuditVehicle(vehicle)) return 'Introduce el identificador del vehículo, por ejemplo T1733 o 5438.';
  return '';
}
export const isAuditSupervisor = value => /^Material supervisor\s*·\s*\S/i.test(value || '') || /^SUPERVISOR_\S/i.test(value || '');
export function auditGroups(type, vehicle='') {
  if(type==='Logística')return [...new Set(SL_ITEMS.map(i=>i.section))].map(title=>({id:SL_ITEMS.find(i=>i.section===title).id.split(':')[0],title,items:SL_ITEMS.filter(i=>i.section===title).map(i=>i.label)}));
  if(type==='Polivalente')return [...new Set(BP_ITEMS.map(i=>i.section))].map((title,index)=>({id:`bp-${index}`,title,items:BP_ITEMS.filter(i=>i.section===title).map(i=>i.label)}));
  if(type==='VIR')return VIR_SECTIONS.map(section=>({id:section.id,title:section.title,items:section.points.flatMap(virPointItems).map(item=>item.label)}));
  if (type === 'TSNU') return tsnuChecklistGroups(vehicle,B1103_CURRENT_VERSION).map(([title, items], index) => ({id:`tsnu-${index}`, title, items:items.map(tsnuChecklistItemLabel)}));
  if (!isSvbChecklist(type)) return [];
  const groups = [];
  for (const [zone, sections] of [['Zona izquierda', SVB_LEFT_WALL_SECTIONS], ['Zona frontal', SVB_FRONT_WALL_SECTIONS], ['Zona derecha', svbRightSections(type)], ['Puerta corredera izquierda', SVB_DOOR_SECTIONS]]) {
    for (const section of sections.filter(s => !s.pendingDefinition)) {
      const children = section.groups || [{title:'', items:section.items}];
      children.forEach((child, index) => groups.push({id:`${zone}-${section.id}-${index}`, title:`${zone} · ${section.title}${child.title ? ` · ${child.title}` : ''}`, items:child.items}));
    }
  }
  groups.push({id:'cabin', title:'Cabina de conducción', items:SVB_CABIN_ITEMS});
  return groups;
}
export function auditItems(type, vehicle='') {
  if(type==='Logística')return SL_ITEMS.map(i=>({...i}));
  if(type==='Polivalente')return BP_ITEMS.map(i=>({...i}));
  if(type==='VIR')return auditGroups(type,vehicle).flatMap(group=>group.items.map((label,index)=>({id:`${group.id}:${index}`,label,section:group.title})));
  return auditGroups(type,vehicle).flatMap(group => group.items.map((label, index) => ({id:`${group.id}:${index}`, label, section:group.title})));
}
export function auditComplete(draft) {
  const items = draft?.catalog || [];
  return validAuditVehicle(draft?.vehicle) && AUDIT_TYPES.includes(draft?.type) && items.length > 0 && items.every(item => ['ok','issue'].includes(draft.answers?.[item.id]));
}
export function refreshPendingAudit(draft) {
  if (draft.confirmedAt || draft.type==='Polivalente' || draft.type==='Logística' || draft.type==='VIR' || isSvbChecklist(draft.type) || (draft.type==='TSNU' && isB1103Checklist(draft.vehicle))) return draft;
  const catalog=auditItems(draft.type,draft.vehicle),answers={},notes={};
  for(const item of catalog){
    const previous=draft.catalog.find(old=>(draft.type==='Polivalente'?old.id===item.id:old.section===item.section) && old.label===item.label);
    if(previous && Object.hasOwn(draft.answers,previous.id))answers[item.id]=draft.answers[previous.id];
    if(previous && Object.hasOwn(draft.notes || {},previous.id))notes[item.id]=draft.notes[previous.id];
  }
  return {...draft,catalog,answers,notes};
}
export function markAuditGroupCorrect(draft, groupId) {
  const answers = {...draft.answers};
  for (const item of draft.catalog.filter(item => item.id.startsWith(`${groupId}:`))) {
    if (!isSvbKitSeal(item.label) && answers[item.id] !== 'issue') answers[item.id] = 'ok';
  }
  return {...draft, answers, confirmedAt:null};
}
export function readAudits(storage) {
  const raw = storage.getItem(AUDIT_STORAGE_KEY);
  if (!raw) return [];
  const value = JSON.parse(raw);
  if (!Array.isArray(value)) throw new Error('No se pueden leer las auditorías guardadas. No se han sobrescrito.');
  return value;
}
export function saveAudit(storage, draft) {
  const rows = readAudits(storage);
  storage.setItem(AUDIT_STORAGE_KEY, JSON.stringify([...rows.filter(row => row.id !== draft.id), draft]));
}
export function auditRequest(draft) {
  if (!auditComplete(draft)) throw new Error('Revisa todos los materiales antes de enviar.');
  return {p_id:draft.id, p_vehicle:normalizeAuditVehicle(draft.vehicle), p_type:draft.type,
    p_items:draft.catalog.map(item => ({...item, status:draft.answers[item.id], note:String(draft.notes?.[item.id] || '').slice(0,1000)}))};
}
