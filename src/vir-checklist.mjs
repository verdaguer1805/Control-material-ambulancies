export const VIR_CHECKLIST_VERSION = 'VIR-v1';
export const VIR_NOTE_MAX_LENGTH = 50;

const freezeMaterials = materials => Object.freeze(materials.map(material => Object.freeze(material)));
const VIR_SCHILLER_POCKETS = Object.freeze([
  {
    id: 'vir-posterior-7-schiller-central',
    title: 'Bolsillo central',
    materials: freezeMaterials([
      { id: 'vir-posterior-7-dea', label: 'Parches DEA conectados' },
      { id: 'vir-posterior-7-des', label: 'Parches DES adulto + pediátrico' },
      { id: 'vir-posterior-7-ecg', label: 'Parche ECG' },
      { id: 'vir-posterior-7-gillette', label: 'Gillette' },
    ]),
  },
  {
    id: 'vir-posterior-7-schiller-right',
    title: 'Bolsillo lateral derecho',
    materials: freezeMaterials([
      { id: 'vir-posterior-7-ecg12', label: 'ECG 12 derivaciones' },
      { id: 'vir-posterior-7-pulsi', label: 'Pulsi' },
      { id: 'vir-posterior-7-capno', label: 'Sensor capnógrafo' },
      { id: 'vir-posterior-7-trueta', label: 'Tarjeta acceso Trueta' },
    ]),
  },
  {
    id: 'vir-posterior-7-schiller-left',
    title: 'Bolsillo lateral izquierdo',
    materials: freezeMaterials([
      { id: 'vir-posterior-7-manguito-pedi', label: 'Manguito pediátrico' },
      { id: 'vir-posterior-7-manguito-m', label: 'Manguito normal talla M' },
      { id: 'vir-posterior-7-manguito-obeso', label: 'Manguito obesos' },
    ]),
  },
]);

export const VIR_SECTIONS = Object.freeze([
  {
    id: 'parte-posterior',
    title: 'Parte posterior',
    image: './checklists/vir/01-parte-posterior-punts-grisos.png',
    points: Object.freeze([
      { id: 'vir-posterior-1', number: 1, materials: Object.freeze([{ id: 'vir-posterior-1-material', label: 'Maleta IMA' }]) },
      { id: 'vir-posterior-2', number: 2, materials: Object.freeze([{ id: 'vir-posterior-2-material', label: 'Maleta pediatría' }]) },
      { id: 'vir-posterior-3', number: 3, materials: Object.freeze([{ id: 'vir-posterior-3-material', label: 'Maleta respiratoria' }]) },
      { id: 'vir-posterior-4', number: 4, materials: Object.freeze([{ id: 'vir-posterior-4-material', label: 'Maleta trauma' }]) },
      { id: 'vir-posterior-5', number: 5, materials: Object.freeze([{ id: 'vir-posterior-5-material', label: 'LUCAS' }]) },
      { id: 'vir-posterior-6', number: 6, materials: Object.freeze([{ id: 'vir-posterior-6-material', label: 'Maleta de intervención' }]) },
      { id: 'vir-posterior-7', number: 7, materials: Object.freeze([
        { id: 'vir-posterior-7-schiller', label: 'Schiller', subgroups: VIR_SCHILLER_POCKETS },
        { id: 'vir-posterior-7-respirador', label: 'Respirador' },
        { id: 'vir-posterior-7-aspirador', label: 'Aspirador de secreciones' },
      ]) },
      { id: 'vir-posterior-8', number: 8, materials: Object.freeze([
        { id: 'vir-posterior-8-impresora', label: 'Impresora portátil' },
        { id: 'vir-posterior-8-analitica', label: 'Analítica seca' },
        { id: 'vir-posterior-8-cargadores', label: 'Cargadores' },
        { id: 'vir-posterior-8-bomba', label: 'Bomba de perfusión + soporte' },
        { id: 'vir-posterior-8-nebulizador', label: 'Nebulizador de malla' },
      ]) },
    ]),
  },
  {
    id: 'detras-sillon-asistencial',
    title: 'Detrás del sillón asistencial',
    image: './checklists/vir/02-detras-sillon-asistencial-punt-gris.png',
    points: Object.freeze([
      { id: 'vir-sillon-1', number: 1, materials: Object.freeze([
        { id: 'vir-sillon-1-martillo', label: 'Martillo cortacinturones' },
        { id: 'vir-sillon-1-pata', label: 'Pata de cabra' },
        { id: 'vir-sillon-1-cizalla', label: 'Cizalla' },
      ]) },
    ]),
  },
  {
    id: 'parte-asistencial',
    title: 'Parte asistencial',
    image: './checklists/vir/03-parte-asistencial-punt-gris.png',
    points: Object.freeze([
      { id: 'vir-asistencial-1', number: 1, materials: Object.freeze([{ id: 'vir-asistencial-1-nevera', label: 'Nevera', choices: Object.freeze(['Funciona', 'No funciona']) }]) },
    ]),
  },
  {
    id: 'cabina-conduccion',
    title: 'Cabina de conducción',
    image: null,
    points: Object.freeze([
      { id: 'vir-cabina-materiales', materials: Object.freeze([
        { id: 'vir-cabina-1-tarjeta-gasoil', label: 'Tarjeta gasoil' },
        { id: 'vir-cabina-2-parte-accidentes', label: 'Parte de accidentes' },
        { id: 'vir-cabina-3-hoja-reclamaciones', label: 'Hoja de reclamaciones' },
        { id: 'vir-cabina-4-tarjeta-trueta', label: 'Tarjeta Trueta' },
        { id: 'vir-cabina-5-seguro-coche', label: 'Seguro del coche' },
        { id: 'vir-cabina-6-certificacion-sanitaria', label: 'Certificación sanitaria' },
        { id: 'vir-cabina-7-hoja-limpieza', label: 'Hoja de limpieza' },
        { id: 'vir-cabina-8-lote-cono', label: 'Linterna + cono' },
        { id: 'vir-cabina-9-baterias-sepura', label: 'Baterías Sepura · 2 unidades' },
        { id: 'vir-cabina-10-cargadores', label: 'Cargadores · 2 unidades' },
        { id: 'vir-cabina-11-tablet-cargador', label: 'Tablet + cargador' },
        { id: 'vir-cabina-12-telefono-unidad', label: 'Teléfono de la unidad' },
      ]) },
    ]),
  },
]);

export const VIR_POINTS = Object.freeze(VIR_SECTIONS.flatMap(section => section.points));
export function virMaterialItems(material) {
  return [material, ...(material?.subgroups || []).flatMap(group => group.materials || [])];
}
export function virPointItems(point) {
  return (point.materials || []).flatMap(virMaterialItems);
}
export const VIR_ITEMS = Object.freeze(VIR_POINTS.flatMap(virPointItems));
export const VIR_ITEM_IDS = new Set(VIR_ITEMS.map(item => item.id));

export function createVirDraft({ unit, lot, zone, startedAt = new Date().toISOString() }) {
  if (!unit || !lot || !zone) throw new Error('Faltan unitat, lot o zona');
  return {
    checklist: 'VIR',
    checklistVersion: VIR_CHECKLIST_VERSION,
    unit,
    lot,
    zone,
    startedAt,
    answers: {},
    notes: {},
    completed: false,
  };
}

export function setVirItem(draft, itemId, answer, note = '') {
  if (!VIR_ITEM_IDS.has(itemId)) throw new Error('Punt VIR desconegut');
  if (!['ok', 'issue'].includes(answer)) throw new Error('Resposta VIR no vàlida');
  const cleanNote = String(note || '').slice(0, VIR_NOTE_MAX_LENGTH);
  return {
    ...draft,
    answers: { ...(draft.answers || {}), [itemId]: answer },
    notes: { ...(draft.notes || {}), ...(cleanNote ? { [itemId]: cleanNote } : {}) },
  };
}

export function validateVirDraft(draft) {
  const missing = VIR_ITEMS.filter(item => !['ok', 'issue'].includes(draft?.answers?.[item.id])).map(item => item.id);
  return { valid: missing.length === 0, missing };
}

export function completeVirDraft(draft) {
  const validation = validateVirDraft(draft);
  if (!validation.valid) throw new Error(`Checklist VIR incomplet: ${validation.missing.join(', ')}`);
  return { ...draft, completed: true, completedAt: new Date().toISOString() };
}

// Updating the template never removes answers or notes already saved locally.
export function preserveVirDraft(existing, { unit, lot, zone } = {}) {
  const base = createVirDraft({
    unit: unit || existing?.unit,
    lot: lot || existing?.lot,
    zone: zone || existing?.zone,
    startedAt: existing?.startedAt || new Date().toISOString(),
  });
  return {
    ...base,
    ...existing,
    checklist: 'VIR',
    checklistVersion: VIR_CHECKLIST_VERSION,
    answers: { ...(existing?.answers || {}) },
    notes: { ...(existing?.notes || {}) },
  };
}

export function markerClass(answer) {
  if (answer === 'ok') return 'ok';
  if (answer === 'issue') return 'issue';
  return 'pending';
}
