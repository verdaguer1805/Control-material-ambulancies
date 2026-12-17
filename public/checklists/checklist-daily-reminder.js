import {svbAssignedGuard,svbGuardPeriod,svbGuardStatus} from './svb-guard-window.js';

// Local advisory state only. Nothing here sends data, changes answers, or grants access.
export const DAILY_REMINDER_RECEIPTS_KEY='cma_daily_checklist_receipts_v1';
export const DAILY_REMINDER_ACKNOWLEDGED_KEY='cma_daily_checklist_acknowledged_v1';
const LIMIT=64,FIELDS=['lot','zone','unit','type','guardCode','guardStartedAt'];
const PENDING_PREFIX='cma_checklist_pending_v1:',BP_PREFIX='cma_bp_review_v1:';
const MADRID=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Madrid',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'});
const parts=date=>Object.fromEntries(MADRID.formatToParts(date).map(part=>[part.type,part.value]));
const text=value=>typeof value==='string'&&value.trim().length>0;
const timestamp=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value)&&Number.isFinite(Date.parse(value));
function canonicalScope(value){
 if(!value||FIELDS.some(field=>!text(value[field]))||!['SVB','BP','SL','VIR'].includes(value.type))return null;
 const period=svbGuardPeriod(value.guardStartedAt);
 if(!period||period.code!==value.guardCode)return null;
 return {...Object.fromEntries(FIELDS.map(field=>[field,value[field]])),guardStartedAt:period.start};
}
function sameScope(a,b){return FIELDS.every(field=>a[field]===b[field]);}
const normalizedKey=value=>JSON.stringify(FIELDS.map(field=>value[field]));
function sameStart(a,b){return timestamp(a)&&timestamp(b)&&Date.parse(a)===Date.parse(b);}

export function dailyReminderScope(config={},now=new Date()){
 try{
  if(!config||typeof config!=='object')return null;
  const {lot,zone,unit,service,checklist,shift,role='unit'}=config;
  if(role!=='unit'||service!=='TSU'||![lot,zone,unit].every(text)||!['SVB','SVB 4x4','VIR','Polivalente','BP','Logística'].includes(checklist))return null;
  if(checklist==='Logística'&&!/^SL\d+$/i.test(unit))return null;
  if(/^SUPERVISOR_|^Material supervisor(?:\s*·|$)/i.test(unit))return null;
  const instant=new Date(now);if(!Number.isFinite(+instant))return null;
  const guard=svbAssignedGuard(shift,instant);
  if(!guard||svbGuardStatus({guardStartedAt:guard.start,guardCode:guard.code},instant)!=='current')return null;
  const start=parts(new Date(guard.start)),current=parts(instant);
  // Compare Madrid civil dates, not just the hour: 00:30 still belongs to yesterday's 24h guard.
  if(`${current.year}${current.month}${current.day}${current.hour}`<`${start.year}${start.month}${start.day}11`)return null;
  return {lot,zone,unit,type:checklist==='Logística'?'SL':checklist==='VIR'?'VIR':['BP','Polivalente'].includes(checklist)?'BP':'SVB',guardCode:guard.code,guardStartedAt:guard.start};
 }catch{return null;}
}

export function dailyReminderKey(scope){
 try{const value=canonicalScope(scope);return value?normalizedKey(value):'';}catch{return '';}
}

function readLedger(storage,key,receipts){
 const raw=storage.getItem(key);if(raw===null)return [];
 const value=JSON.parse(raw);
 if(!value||value.version!==1||!Array.isArray(value.entries)||value.entries.length>LIMIT)throw new Error('INVALID_REMINDER_LEDGER');
 const keys=new Set();
 return value.entries.map(row=>{
  const scope=canonicalScope(row),id=scope?normalizedKey(scope):'';
  if(!scope||!id||keys.has(id)||(receipts&&!timestamp(row.receivedAt)))throw new Error('INVALID_REMINDER_ENTRY');
  keys.add(id);return receipts?{...scope,receivedAt:row.receivedAt}:scope;
 });
}
function writeLedgerEntry(storage,key,scope,receivedAt){
 const value=canonicalScope(scope),id=value?normalizedKey(value):'';if(!id)return false;
 const receipts=key===DAILY_REMINDER_RECEIPTS_KEY;
 if(receipts&&!timestamp(receivedAt))return false;
 const rows=readLedger(storage,key,receipts),existing=rows.find(row=>normalizedKey(row)===id);
 // A retry of the same confirmation/acknowledgement does not change dates or ledger order.
 if(existing&&(!receipts||existing.receivedAt===receivedAt))return true;
 const entries=[...rows.filter(row=>normalizedKey(row)!==id),receipts?{...value,receivedAt}:value].slice(-LIMIT);
 storage.setItem(key,JSON.stringify({version:1,entries}));return true;
}

// Call ONLY after a successful server response with submitted_at, never on a click or local green marks.
export function rememberDailyReminderReceipt(storage,scope,receivedAt){
 try{return writeLedgerEntry(storage,DAILY_REMINDER_RECEIPTS_KEY,scope,receivedAt);}catch{return false;}
}
export function acknowledgeDailyReminder(storage,scope){
 try{return writeLedgerEntry(storage,DAILY_REMINDER_ACKNOWLEDGED_KEY,scope);}catch{return false;}
}
export function isDailyReminderAcknowledged(storage,scope){
 try{
  const id=dailyReminderKey(scope);if(!id)return true;
  return readLedger(storage,DAILY_REMINDER_ACKNOWLEDGED_KEY,false).some(row=>normalizedKey(row)===id);
 }catch{return true;} // Unreadable local data must not create an unavoidable repeated modal.
}

function storageKeys(storage){
 const length=storage.length;if(!Number.isInteger(length)||length<0)throw new Error('UNREADABLE_STORAGE');
 const keys=[];for(let index=0;index<length;index++){const key=storage.key(index);if(typeof key!=='string')throw new Error('UNREADABLE_STORAGE_KEY');keys.push(key);}return keys;
}
function identityFromKey(key,prefix,names){
 const values=JSON.parse(key.slice(prefix.length));
 if(!Array.isArray(values)||values.length!==names.length||!values.every(text))throw new Error('INVALID_SCOPED_KEY');
 return Object.fromEntries(names.map((name,index)=>[name,values[index]]));
}
function pendingForGuard(storage,scope,keys){
 let pending=false;
 for(const key of keys){
  if(!key.startsWith(PENDING_PREFIX))continue;
  const identity=identityFromKey(key,PENDING_PREFIX,['lot','zone','unit','type','guardCode','vehicle']);
  if(['lot','zone','unit','type','guardCode'].some(field=>identity[field]!==scope[field]))continue;
  const raw=storage.getItem(key);if(raw===null)continue;
  const row=JSON.parse(raw);
  if(!row||!text(row.attemptId)||!/^\d{4}$/.test(identity.vehicle)||Object.keys(identity).some(field=>row[field]!==identity[field])||!sameStart(row.guardStartedAt,scope.guardStartedAt))throw new Error('INVALID_PENDING_RECORD');
  pending=true;
 }
 return pending;
}
function hasUnscopedLegacySvbMarker(storage,scope,keys){
 const prefix=`cma_svb_submitted_v1:${scope.unit}:${scope.guardCode}:`;let found=false;
 for(const key of keys){
  if(!key.startsWith(prefix))continue;
  const value=storage.getItem(key);if(value===null)continue;
  if(!/^\d{4}$/.test(key.slice(prefix.length))||!timestamp(value))throw new Error('INVALID_SVB_CONFIRMATION');
  found=true;
 }
 // Even an exact current context is not immutable provenance: opening another lot
 // can rewrite that context while leaving this old, unscoped marker untouched.
 // Preserve old confirmations without claiming that another lot/zone sent anything.
 return found;
}
function legacyBpConfirmation(storage,scope,keys){
 let confirmed=false;
 for(const key of keys){
  if(!key.startsWith(BP_PREFIX))continue;
  const identity=identityFromKey(key,BP_PREFIX,['lot','zone','unit','guardCode','vehicle']);
  if(['lot','zone','unit','guardCode'].some(field=>identity[field]!==scope[field]))continue;
  const raw=storage.getItem(key);if(raw===null)continue;
  const row=JSON.parse(raw);
  if(!row||Object.keys(identity).some(field=>row[field]!==identity[field])||!/^\d{4}$/.test(identity.vehicle)||!sameStart(row.guardStartedAt,scope.guardStartedAt))throw new Error('INVALID_BP_DRAFT_SCOPE');
  if(row.confirmedAt!==undefined){if(!timestamp(row.confirmedAt))throw new Error('INVALID_BP_CONFIRMATION');confirmed=true;}
 }
 return confirmed;
}

export function readDailyReminderState(storage,scope){
 try{
  const value=canonicalScope(scope);if(!value)return 'unknown';
  const keys=storageKeys(storage),receipts=readLedger(storage,DAILY_REMINDER_RECEIPTS_KEY,true);
  const pending=pendingForGuard(storage,value,keys);
  // A new failed attempt takes priority over an older successful submission for this guard.
  if(pending)return 'pending-sync';
  // A properly scoped server receipt supersedes ambiguous legacy local metadata.
  if(receipts.some(row=>sameScope(row,value)))return 'confirmed';
  if(value.type==='SVB')return hasUnscopedLegacySvbMarker(storage,value,keys)?'unknown':'unconfirmed';
  if(value.type==='SL')return 'unconfirmed'; // SL always writes the scoped server receipt above.
  return legacyBpConfirmation(storage,value,keys)?'confirmed':'unconfirmed';
 }catch{return 'unknown';}
}
