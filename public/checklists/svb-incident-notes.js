// Optional notes live beside, never inside, the existing answer/quantity keys.
export const SVB_NOTE_LIMIT = 50;
export const svbNoteId = (zone, section, item) => JSON.stringify([zone, String(section), item]);
export const svbNotesKey = (context, vehicle) => 'cma_svb_incident_notes_v1:' + JSON.stringify([
  context.lot || '', context.zone || '', context.unit || '', context.guardCode || '', vehicle || '',
]);
export function readSvbNotes(storage, context, vehicle) {
  const raw = storage.getItem(svbNotesKey(context, vehicle));
  if (raw === null) return {};
  const notes = JSON.parse(raw);
  if (!notes || typeof notes !== 'object' || Array.isArray(notes) ||
    Object.values(notes).some(value => typeof value !== 'string' || value.length > SVB_NOTE_LIMIT))
    throw new Error('No se pueden leer las observaciones guardadas. No borres los datos; avisa a supervisión.');
  return notes;
}
export function writeSvbNote(storage, context, vehicle, zone, section, item, value) {
  if (typeof value !== 'string' || value.length > SVB_NOTE_LIMIT) throw new Error('Máximo 50 caracteres.');
  const notes = readSvbNotes(storage, context, vehicle);
  const id = svbNoteId(zone, section, item);
  if (value) notes[id] = value; else delete notes[id];
  storage.setItem(svbNotesKey(context, vehicle), JSON.stringify(notes));
}
export function svbNotesForAnswers(storage, context, vehicle, answers) {
  const saved = readSvbNotes(storage, context, vehicle), notes = {};
  for (const zone of ['left', 'front', 'right', 'cabin', 'door'])
    for (const [section, items] of Object.entries(answers[zone] || {}))
      for (const [item, status] of Object.entries(items || {})) {
        const id = svbNoteId(zone, section, item);
        if (status === 'issue' && saved[id]?.trim()) notes[id] = saved[id].trim();
      }
  return notes;
}
export function svbIncidentNote(answers, zone, section, item) {
  const note = answers?._notes?.[svbNoteId(zone, section, item)];
  return typeof note === 'string' ? note : '';
}
