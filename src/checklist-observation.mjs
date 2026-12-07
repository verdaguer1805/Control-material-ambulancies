export {SVB_NOTE_LIMIT as CHECKLIST_NOTE_LIMIT} from '../public/checklists/svb-incident-notes.js';
import {SVB_NOTE_LIMIT} from '../public/checklists/svb-incident-notes.js';
export const canEditChecklistNote=(previous,next)=>typeof next==='string' &&
 (next.length<=SVB_NOTE_LIMIT || (previous.length>SVB_NOTE_LIMIT && next.length<=previous.length));
export function checklistIssueNotes(draft){
 return Object.fromEntries(Object.entries(draft.notes||{}).filter(([item,note])=>draft.answers?.[item]==='issue'&&typeof note==='string'&&note.trim()).map(([item,note])=>[item,note.trim()]));
}
export const withChecklistNote=(label,notes,item)=>label+(typeof notes?.[item]==='string'&&notes[item]?` — ${notes[item]}`:'');
