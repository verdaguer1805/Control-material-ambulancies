import {SL_DRAFT_SECTIONS, slDraftItemLabel} from './sl-checklist-draft.mjs';
export const SL_VERSION = 'sl-material-v1';
export const SL_ITEMS = SL_DRAFT_SECTIONS.flatMap(section => section.items.map(item => ({
  id: `${section.id}:${item.id}`, label: slDraftItemLabel(item),
  section: `${section.area} · ${section.title}`,
})));
export const isSlUnit = unit => /^SL\d+$/i.test(String(unit || '').trim());
export const slComplete = draft => !!draft?.catalog?.length && draft.catalog.every(item => ['ok','issue'].includes(draft.answers?.[item.id]));
export const slSnapshot = draft => JSON.stringify(draft.catalog.map(item => [item.id, draft.answers?.[item.id] || '', draft.notes?.[item.id] || '']));
export const slDraftKey = ({lot, zone, unit, guardCode, vehicle}) => 'cma_sl_review_v1:' + JSON.stringify([lot, zone, unit, guardCode, vehicle]);
export function newSlDraft(scope, id) {
  return {...scope, id, type:'Logística', templateVersion:SL_VERSION, catalog:SL_ITEMS.map(item => ({...item})), answers:{}, notes:{}};
}
// Persisted snapshots own their required items. Never replace them with SL_ITEMS on resume.
export function readSlDraft(storage, scope) {
  const raw = storage.getItem(slDraftKey(scope));
  if (!raw) return null;
  const saved = JSON.parse(raw);
  if (slDraftKey(saved) !== slDraftKey(scope) || saved.guardStartedAt !== scope.guardStartedAt || !saved.id ||
      !Array.isArray(saved.catalog) || !saved.catalog.length || !saved.answers || typeof saved.answers !== 'object' || Array.isArray(saved.answers) ||
      new Set(saved.catalog.map(item => item.id)).size !== saved.catalog.length ||
      saved.catalog.some(item => !item.id || !item.label || !item.section)) throw new Error('Borrador SL no válido');
  return saved;
}
export function slPayload(draft) {
  if (!slComplete(draft)) throw new Error('Completa todos los materiales antes de enviar.');
  if(draft.catalog.some(item=>String(draft.notes?.[item.id]||'').length>50))throw new Error('Máximo 50 caracteres por observación.');
  return {p_id:draft.id, p_guard_code:draft.guardCode, p_vehicle_label:draft.vehicle, p_guard_started_at:draft.guardStartedAt,
    p_template_version:draft.templateVersion,
    p_items:draft.catalog.map(item => ({...item, status:draft.answers[item.id], note:draft.answers[item.id]==='issue'?String(draft.notes?.[item.id] || ''):''}))};
}
