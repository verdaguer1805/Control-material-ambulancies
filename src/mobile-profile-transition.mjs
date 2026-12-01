// This is an unresolved operation, never an authorization or an access code.
export const MOBILE_PROFILE_TRANSITION_KEY='cma_mobile_profile_transition_v1';
const targetKeys=['full_name','lot','zone','warehouse_id'];
export function readMobileProfileTransition(storage){
 try{
  const raw=storage.getItem(MOBILE_PROFILE_TRANSITION_KEY);if(!raw)return null;
  const value=JSON.parse(raw);
  if(value?.version!==1||typeof value.request_id!=='string'||!value.request_id||
    !value.expected_snapshot||typeof value.expected_snapshot!=='object'||Array.isArray(value.expected_snapshot)||
    !targetKeys.every(key=>typeof value.target?.[key]==='string'&&value.target[key]))return {unreadable:true};
  return value;
 }catch{return {unreadable:true};}
}
export function rememberMobileProfileTransition(storage,{request_id,expected_snapshot,target}){
 const value={version:1,request_id,expected_snapshot,target:Object.fromEntries(targetKeys.map(key=>[key,target?.[key]]))};
 if(!request_id||!expected_snapshot||typeof expected_snapshot!=='object'||Array.isArray(expected_snapshot)||!targetKeys.every(key=>typeof value.target[key]==='string'&&value.target[key]))throw new Error('MOBILE_PROFILE_STATE_UNCONFIRMED');
 try{storage.setItem(MOBILE_PROFILE_TRANSITION_KEY,JSON.stringify(value));}
 catch{throw new Error('MOBILE_PROFILE_STORAGE_FAILED');}
 return value;
}
export function forgetMobileProfileTransition(storage){
 try{storage.removeItem(MOBILE_PROFILE_TRANSITION_KEY);}catch{throw new Error('MOBILE_PROFILE_STORAGE_FAILED');}
}
export function definitiveProfileRejection(error){
 const message=String(error?.message||error||'');
 return /\b(INVALID_AUDITOR_AUTHORIZATION|AUDITOR_ACCESS_LOCKED|AUDITOR_FULL_NAME_REQUIRED|AUDITOR_PENDING_WORK|AUDITOR_RECOVERY_SCOPE_MISMATCH|AUDITOR_RECOVERY_REVISION_MISMATCH|AUDITOR_WAREHOUSE_MISMATCH|UNIT_SHIFT_MUST_BE_CLOSED|MOBILE_PROFILE_CHANGED|MOBILE_PROFILE_CONFLICT|MOBILE_UNIT_WORK_PENDING|MOBILE_TRANSITION_REQUEST_REUSED|MOBILE_UNIT_PROFILE_ACTIVE|MOBILE_PROFILE_INVALID_REQUEST|MOBILE_PROFILE_CONFIRMATION_FAILED)\b/.test(message);
}
