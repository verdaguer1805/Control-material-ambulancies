import { checklistFingerprint, checklistReminderKind, showChecklistSendReminder } from './checklist-send-reminder.js?v=325';
import { SVB_LEFT_WALL_SECTIONS, sectionStatus, leftRequiredSections, pinSvbLeftVersion } from './svb-left-wall-data.js?v=325';
import { SVB_FRONT_WALL_SECTIONS, frontSectionStatus, frontRequiredSections, pinSvbFrontVersion } from './svb-front-wall-data.js?v=325';
import { SVB_RIGHT_ZONE_SECTIONS, rightZoneStatus } from './svb-right-zone-data.js?v=325';
import { SVB_DOOR_SECTIONS, doorSectionStatus, doorRequired } from './svb-door-data.js?v=325';
import { cabinStatus } from './svb-cabin-data.js?v=325';
import { svbGuardStatus } from './svb-guard-window.js?v=325';
import { readSvbVehicleAssignment } from './svb-vehicle-assignment.js?v=325';

import {pinSvbTemplate,pinSvbRightVersion,svbRightSections} from './svb-template.js?v=325';
import {readChecklistPending} from './checklist-pending.js?v=325';
import {svbNotesForAnswers} from './svb-incident-notes.js?v=325';
const read = (storage, key) => { try { return JSON.parse(storage.getItem(key) || '{}'); } catch { return {}; } };
const scopeOf = (context, vehicle) => `${context.unit}:${context.guardCode}:${vehicle}`;
export const svbSentSnapshotKey = (context, vehicle) => `cma_svb_sent_snapshot_v1:${scopeOf(context, vehicle)}`;
export function svbAnswerSnapshot(storage, context, vehicle) {
  pinSvbFrontVersion(storage,context,vehicle);
  const type=pinSvbTemplate(storage,context,vehicle);
  const leftVersion=pinSvbLeftVersion(storage,context,vehicle);
  const answers=Object.fromEntries(['left', 'front', 'right', 'cabin', 'door'].map(zone => [zone,
    read(storage, `cma_svb_${zone}_${zone === 'right' ? 'zone' : 'wall'}_mobile_test_v1:${scopeOf(context, vehicle)}`)]));
  if(type==='SVB')answers._template={type:'SVB',version:pinSvbRightVersion(storage,context,vehicle)};
  Object.defineProperty(answers,'_leftVersion',{value:leftVersion,enumerable:false});
  const notes=svbNotesForAnswers(storage,context,vehicle,answers);
  if(Object.keys(notes).length)answers._notes=notes;
  return answers;
}
export function svbReviewComplete(answers, confirmed) {
  const sectionsComplete = (sections, status, values) => sections.every(section => status(section, values) !== 'pending');
  const type=answers._template?.type || 'SVB 4x4';
  const storedVersion=answers._template?.version;
  const inferredVersion=type==='SVB 4x4' && Object.values(answers.right||{}).some(group=>Object.hasOwn(group||{},'Bolsas de hielo · 2 unidades')) ? 1 : 2;
  const rightVersion=storedVersion ?? (type==='SVB' ? 1 : inferredVersion);
  const leftVersion=answers._leftVersion ?? (Object.values(answers.left||{}).some(group=>Object.hasOwn(group||{},'Cánula Yankauer · 3 unidades'))?1:2);
  return sectionsComplete(leftRequiredSections(SVB_LEFT_WALL_SECTIONS, answers.left, confirmed,leftVersion), sectionStatus, answers.left)
    && sectionsComplete(frontRequiredSections(SVB_FRONT_WALL_SECTIONS, answers.front, confirmed), frontSectionStatus, answers.front)
    && sectionsComplete(svbRightSections(type,rightVersion), rightZoneStatus, answers.right)
    && cabinStatus(answers.cabin) !== 'pending'
    && (!doorRequired(answers.door, confirmed) || sectionsComplete(SVB_DOOR_SECTIONS, doorSectionStatus, answers.door));
}
export function rememberSvbSubmission(storage, context, vehicle, answers) {
  storage.setItem(svbSentSnapshotKey(context, vehicle), checklistFingerprint(answers));
}

export function installSvbSendReminder({ overview = false, send, canPrompt = () => true } = {}) {
  let shownThisVisit = false, closeModal = null;
  function check() {
    if (!canPrompt()) return;
    const context = read(localStorage, 'cma_svb_checklist_context_v1');
    const vehicle = readSvbVehicleAssignment(localStorage, context.unit, context.guardCode);
    if (context.checklist !== 'SVB' || !context.lot || !context.zone || !/^\d{4}$/.test(vehicle) || !['current', 'upcoming'].includes(svbGuardStatus(context))) {
      closeModal?.(); closeModal = null; return;
    }
    const scope = scopeOf(context, vehicle);let answers;
    try { answers=svbAnswerSnapshot(localStorage, context, vehicle); } catch { return; }
    // A persistent pending warning replaces the completion prompt after a failed send.
    // The existing Enviar button remains available; do not stack competing dialogs.
    if(readChecklistPending(localStorage,{...context,type:'SVB',vehicle}))return;
    const confirmed = Boolean(localStorage.getItem(`cma_svb_submitted_v1:${scope}`));
    const snapshot = checklistFingerprint(answers), sentKey = svbSentSnapshotKey(context, vehicle);
    // Old confirmed checklists have no baseline. Adopt one without inventing an edit.
    if (confirmed && !localStorage.getItem(sentKey)) rememberSvbSubmission(localStorage, context, vehicle, answers);
    const complete = svbReviewComplete(answers, confirmed);
    const kind = checklistReminderKind({ complete, confirmed, snapshot, sentSnapshot: localStorage.getItem(sentKey), reviewingFinished: overview });
    if (overview) {
      const intentKey = `cma_svb_send_intent_v1:${scope}`;
      const intent = sessionStorage.getItem(intentKey); sessionStorage.removeItem(intentKey);
      if (intent === snapshot && complete) { void send(); return; }
    }
    const notifiedKey = `cma_svb_prompt_seen_v1:${scope}`;
    if (!kind || closeModal || (!overview && shownThisVisit) || sessionStorage.getItem(notifiedKey) === snapshot) return;
    shownThisVisit = true; sessionStorage.setItem(notifiedKey, snapshot);
    closeModal = showChecklistSendReminder(kind, () => {
      closeModal = null;
      // Recheck context/completeness in the existing submit handler; never send a different guard.
      if (overview) return send();
      sessionStorage.setItem(`cma_svb_send_intent_v1:${scope}`, snapshot);
      location.assign('./svb-zones.html?v=325');
    }, () => { closeModal = null; });
  }
  addEventListener('cma:svb-answers-changed', () => queueMicrotask(check));
  document.addEventListener('click', event => {if(!event.target.closest?.('.svb-incident-note,.no'))queueMicrotask(check);});
  addEventListener('pageshow', check);
  addEventListener('focus', check);
  addEventListener('storage', check);
  setTimeout(check, 0);
}




