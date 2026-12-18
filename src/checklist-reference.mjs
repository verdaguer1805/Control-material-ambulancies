import {checklistItemDisplayName} from '../public/checklists/checklist-item-display.js';
import { SVB_LEFT_WALL_SECTIONS } from './svb-left-wall-data.mjs';
import { SVB_FRONT_WALL_SECTIONS } from './svb-front-wall-data.mjs';
import { SVB_RIGHT_ZONE_SECTIONS } from './svb-right-zone-data.mjs';
import { SVB_DOOR_SECTIONS } from './svb-door-data.mjs';
import { SVB_CABIN_ITEMS } from './svb-cabin-data.mjs';
import { TSNU_CHECKLIST_CATALOGS, tsnuChecklistItemLabel } from './tsnu-checklist-catalog.mjs';
import { bpItemLabel } from './bp-quantity.mjs';
import {BP_ZONES} from './bp-operational.mjs';
import {SL_DRAFT_SECTIONS,slDraftItemLabel} from './sl-checklist-draft.mjs';
import {b1103RevisedGroups} from './b1103-revised.mjs';
import {isSvbChecklist,svbRightSections} from '../public/checklists/svb-template.js';
import {VIR_SECTIONS} from './vir-checklist.mjs';

export const canReadChecklistReference = access => ['owner', 'supervisor', 'logistics'].includes(access?.role);
export const CHECKLIST_REFERENCE_TYPES = [
  ['SVB', 'SVB'], ['SVB 4x4','SVB 4x4'], ['T', 'TSNU · Tango (T)'], ['K', 'TSNU · Kilo (K)'], ['KE', 'TSNU · Kilo Eco (KE)'],
  ['KB', 'TSNU · KB'], ['VL', 'TSNU · VL'],
  ['B1103','TSNU · B1103 · Checklist provisional'],
  ['BP', 'BP · Polivalente'], ['Logística', 'Logística'], ['VIR', 'VIR · Vehículo de intervención rápida'],
];
const svbAreas = [
  ['Zona izquierda', SVB_LEFT_WALL_SECTIONS], ['Zona frontal', SVB_FRONT_WALL_SECTIONS],
  ['Zona derecha', SVB_RIGHT_ZONE_SECTIONS], ['Puerta corredera izquierda', SVB_DOOR_SECTIONS],
  ['Cabina de conducción', [{ id: 'cabina', title: 'Cabina de conducción', items: SVB_CABIN_ITEMS }]],
];
function rawChecklistReferenceSections(type) {
  if(type==='Logística')return SL_DRAFT_SECTIONS.map(s=>({key:s.id,area:s.area,title:s.title,groups:[{title:'',items:s.items.map(slDraftItemLabel)}]}));
  if(type==='BP')return BP_ZONES.flatMap(zone=>zone.groups.map(section=>({
    key:section.id,area:zone.title,title:section.title,
    groups:[{title:'',items:section.items.map(bpItemLabel)}],
  })));
  if(type==='VIR')return VIR_SECTIONS.map(section=>({
    key:`VIR:${section.id}`,
    area:'',
    title:section.title,
    groups:section.points.flatMap(point=>{
      const pointTitle=point.number==null?'':`Compartimento ${point.number}`;
      const topLevel={title:pointTitle,items:[]};
      const groups=[topLevel];
      const display=item=>item.choices?.length ? `${item.label} · ${item.choices.join(' / ')}` : item.label;
      for(const item of point.materials){
        topLevel.items.push(display(item));
        for(const subgroup of item.subgroups || []) groups.push({
          title:[pointTitle,item.label,subgroup.title].filter(Boolean).join(' · '),
          items:(subgroup.materials || []).map(display),
        });
      }
      return groups.filter(group=>group.items.length);
    }),
  }));
  if (isSvbChecklist(type)) return svbAreas.map(([area,sections])=>[area,area==='Zona derecha'?svbRightSections(type):sections]).flatMap(([area, sections]) =>
    sections.filter(section => !section.pendingDefinition).map(section => ({
      key: `${area}:${section.id}`, area,
      title: /^(Compartimento\b|Cabina\b)/i.test(section.title)
        ? section.title : `Compartimento ${section.id} · ${section.title}`,
      groups: section.groups || (section.kit ? [
        { title: '', items: section.items.filter(item => !section.kit.items.includes(item)) },
        section.kit,
      ] : [{ title: '', items: section.items }]),
    })));
  if (!Object.hasOwn(TSNU_CHECKLIST_CATALOGS, type)) return [];
  return (type==='B1103'?b1103RevisedGroups():TSNU_CHECKLIST_CATALOGS[type]).map(([title, items], index) => ({
    key: `${type}:${index}`, area: '', title, groups: [{ title: '', items: items.map(tsnuChecklistItemLabel) }],
  }));
}
export function checklistReferenceSections(type) {
  return rawChecklistReferenceSections(type).map(section=>({...section,groups:section.groups.map(group=>({...group,items:group.items.map(checklistItemDisplayName)}))}));
}
const normalize = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export function filterChecklistReference(sections, area, query) {
  const normalized = normalize(query).trim();
  const numbered = normalized.match(/\b(compartiment(?:o)?|cajon)\s+(\d+[a-z]?)\b/);
  const terms = (numbered ? normalized.replace(numbered[0], '') : normalized).split(/\s+/).filter(Boolean);
  return sections.filter(section => (!area || section.area === area)
    && (!numbered || new RegExp(`^${numbered[1] === 'cajon' ? 'cajon n\\.[oº]' : 'compartimento'} ${numbered[2]}(?:\\s|$)`).test(normalize(section.title)))
    && terms.every(term =>
    normalize([section.area, section.title, ...section.groups.flatMap(group => [group.title, ...group.items])].join(' ')).includes(term)));
}
