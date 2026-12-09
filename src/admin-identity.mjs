// Never infer old event authors from a current session/name.
export function adminEventActor(event){
  const name=typeof event?.actor_name==='string'?event.actor_name.trim():'';
  return name || [event?.actor_role,event?.actor_zone].filter(Boolean).join(' · ') || 'No registrado';
}
export async function fetchNamedDeviceHistory(client){
  const result=await client.rpc('list_device_authorization_audit_named_v1');
  // Backwards compatibility only while SQL is not installed. No fallback on
  // denied permissions, network errors or arbitrary database failures.
  if(result.error?.code==='PGRST202' && result.error.message?.includes('list_device_authorization_audit_named_v1')){
    return client.rpc('list_device_authorization_audit_for_admin');
  }
  return result;
}
