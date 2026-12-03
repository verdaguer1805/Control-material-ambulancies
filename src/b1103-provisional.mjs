import {B1103_PHOTO_DRAFT} from './b1103-photo-draft.mjs';

export const isB1103Checklist = unit => String(unit || '').trim().toUpperCase()==='B1103';
export const B1103_PROVISIONAL_VERSION = 'tsnu-b1103-provisional-v1';
export const B1103_ITEM_LABEL = 'Pendiente · 1 unidad';
// Persist the zone and point in each key: 31 distinct answers, never 31 copies
// of the same key. This is a checklist placeholder, NOT a stock material.
export const b1103PointKey = (zone,point) => `B1103 · ${zone.title} · Punto ${point} · ${B1103_ITEM_LABEL}`;
export const B1103_PROVISIONAL_GROUPS = B1103_PHOTO_DRAFT.flatMap(zone =>
  zone.points.map(([point]) => [`${zone.title} · Punto ${point}`,[b1103PointKey(zone,point)]]));
