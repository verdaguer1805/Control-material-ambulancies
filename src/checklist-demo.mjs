import { tsnuChecklistGroups, tsnuChecklistItems, currentTsnuAnswers, TSNU_NEW_FRONT_ITEMS } from './tsnu-checklist-catalog.mjs';
// Deliberately local-only. No production activation flag or Supabase client.
export const DEMO_KEY = "cma_checklist_simulation_v1";
export const VEHICLE_TYPES = ["TSU", "TSNU", "Polivalente", "Logística"];
export const DEMO_ITEMS = ["Gasas (ejemplo)", "Guantes (ejemplo)", "Suero fisiológico (ejemplo)", "Vendas (ejemplo)"];
export const TSNU_CHECKLIST_GROUPS = tsnuChecklistGroups('T');
export const TSNU_CHECKLIST_ITEMS = TSNU_CHECKLIST_GROUPS.flatMap(([, items]) => items);
export const canDemoChecklist = (auth, unit) => Boolean(auth?.checked && auth?.enforcement && !auth?.authorized && unit && !/^Material supervisor/i.test(unit));
export const demoKey = (r) => JSON.stringify([r.lot, r.zone, r.unit, r.date, r.vehicleType || "TSU", r.sessionId || "legacy"]);
export const checklistItems = (record) => isDailyChecklist(record) ? tsnuChecklistItems(record.unit,record.checklistVersion) : DEMO_ITEMS;
export function validDemoDate(date) {
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date;
}
export function inChecklistWindow(start, now) {
  const elapsed = new Date(now).getTime() - new Date(start).getTime();
  return elapsed >= 0 && elapsed < 2 * 60 * 60 * 1000;
}
export const isDailyChecklist = (record) => record.service === "TSNU" || record.vehicleType === "TSNU";
export function localCalendarDate(value = new Date()) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`;
}
export function shouldAutoCloseTsnuShift(record, now = new Date()) {
  const startedDate = record?.startedAt ? localCalendarDate(record.startedAt) : "";
  const shiftDate = validDemoDate(startedDate) ? startedDate : record?.date;
  return Boolean(record && !record.endedAt && validDemoDate(shiftDate) && shiftDate < localCalendarDate(now));
}
export function closeTsnuShiftAutomatically(record, now = new Date()) {
  if (!record || record.endedAt) throw new Error("Esta guardia ya está finalizada.");
  const endedAt = now instanceof Date ? now : new Date(now);
  if (Number.isNaN(endedAt.getTime())) throw new Error("Hora de cierre inválida.");
  // Close at the end of the original calendar day, even if the mobile is
  // reopened several days later. The result never invents completed answers.
  const startedDate=record.startedAt ? localCalendarDate(record.startedAt) : record.date;
  const boundary=new Date(`${startedDate}T00:00:00`);
  boundary.setDate(boundary.getDate()+1);
  const closeAt=Number.isFinite(+boundary)&&boundary<=endedAt ? boundary : endedAt;
  return { ...record, endedAt: closeAt.toISOString(), automaticCloseResult: record.completed ? "completed" : "not_completed" };
}
export function checklistStatus(record, now = new Date()) {
  // Completed checklists from before Baliza V-16 must keep their result.
  // A confirmed old K/KE may contain tool incidents: keep its original result.
  let items = record.completed && isDailyChecklist(record) &&
    ['Cizallas','Pata de cabra'].some(item=>Object.hasOwn(record.answers || {},item))
      ? TSNU_CHECKLIST_ITEMS : checklistItems(record);
  if(record.completed && isDailyChecklist(record) && !Object.hasOwn(record.answers || {},'Baliza V-16'))
    items=items.filter(item=>item!=='Baliza V-16');
  if(record.completed && isDailyChecklist(record) && !TSNU_NEW_FRONT_ITEMS.some(item=>Object.hasOwn(record.answers || {},item)))
    items=items.filter(item=>!TSNU_NEW_FRONT_ITEMS.includes(item));
  if (record.completed && items.length>0 && items.every((m) => ["ok", "issue"].includes(record.answers?.[m])))
    return items.some((m) => record.answers[m] === "issue") ? "Incidencia" : "Correcto";
  if (isDailyChecklist(record)) {
    const today = localCalendarDate(now);
    return record.date < today ? "No realizado" : "Pendiente";
  }
  return record.phase === "closed" ? "No realizado" : "Pendiente";
}
export function readDemo(storage) {
  const raw = storage.getItem(DEMO_KEY);
  if (!raw) return [];
  const records = JSON.parse(raw);
  if (!Array.isArray(records) || records.some((r) => !r || !validDemoDate(r.date) || typeof r.unit !== "string" || !r.lot || !r.zone))
    throw new Error("No se pueden leer las pruebas guardadas. No se han sobrescrito.");
  return records;
}
export function saveDemo(storage, record) {
  if (!validDemoDate(record.date)) throw new Error("Selecciona una fecha válida.");
  const records = readDemo(storage);
  const next = records.filter((r) => demoKey(r) !== demoKey(record));
  next.push(record);
  storage.setItem(DEMO_KEY, JSON.stringify(next));
  return next;
}
export function completeDemo(record) {
  if (!checklistItems(record).length) throw new Error('Checklist pendiente. La plantilla todavía no está disponible.');
  if (!isDailyChecklist(record) && record.phase !== "open") throw new Error("El checklist solo puede realizarse durante las dos primeras horas de la guardia.");
  if (!checklistItems(record).every((m) => ["ok", "issue"].includes(record.answers?.[m]))) throw new Error("Revisa todos los materiales antes de guardar.");
  return { ...record, ...(isDailyChecklist(record)?{answers:currentTsnuAnswers(record)}:{}), completed: true, savedAt: new Date().toISOString(), startedAt: record.startedAt || new Date().toISOString() };
}
export function closeDemoShift(record, pendingMaterial = false) {
  if (!record?.completed) throw new Error("Primero debes enviar el checklist.");
  if (record.endedAt) throw new Error("Esta guardia ya está finalizada.");
  if (pendingMaterial) throw new Error("Envía el consumo o deja las cantidades a cero antes de finalizar.");
  return { ...record, endedAt: new Date().toISOString() };
}
export function filterDemo(records, { lot, zone, warehouse, from, to }) {
  if (!validDemoDate(from) || !validDemoDate(to) || from > to) throw new Error("Revisa el período seleccionado.");
  return records.filter((r) => (!lot || r.lot === lot) && (!zone || r.zone === zone) && (!warehouse || r.warehouse === warehouse) && r.date >= from && r.date <= to)
    .sort((a, b) => a.date.localeCompare(b.date) || a.warehouse.localeCompare(b.warehouse) || a.unit.localeCompare(b.unit));
}
