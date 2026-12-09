export const REPORTS_VIEWER_ROLE='reports_viewer';
// Capabilities come from the validated server session, never from the code/name.
export const hasLotManagement=(access,capability)=>access?.role===REPORTS_VIEWER_ROLE &&
  typeof access?.management_lot==='string' && access.management_lot.trim()!=='' &&
  access?.[`can_manage_${capability}`]===true;
export const canManageDevices=access=>access?.role==='owner'||hasLotManagement(access,'devices');
export const canManageAuditors=access=>['owner','supervisor'].includes(access?.role)||hasLotManagement(access,'devices');
export const managementLots=(access,lots)=>hasLotManagement(access,'devices')||hasLotManagement(access,'inventory')
  ?lots.filter(lot=>lot===access.management_lot):lots;
export const isReportsOnlyAccess=access=>access?.role===REPORTS_VIEWER_ROLE && !hasLotManagement(access,'inventory');
export const canReadAllReportZones=access=>['owner','logistics',REPORTS_VIEWER_ROLE].includes(access?.role);
export const canReadAdminReports=access=>['owner','logistics','supervisor',REPORTS_VIEWER_ROLE].includes(access?.role);
export const canCorrectConsumption=access=>['owner','supervisor'].includes(access?.role);
export const canReadSystemStatus=access=>access?.role==='owner';
export const canReadInoperability=access=>['owner','supervisor',REPORTS_VIEWER_ROLE].includes(access?.role);
export function adminAccessLabel(access){
  if(typeof access?.display_name==='string' && access.display_name.trim())return access.display_name.trim();
  return access?.role===REPORTS_VIEWER_ROLE?(access.display_name||'SOTS-CAP PICORNELL'):access?.role==='owner'?'Propietario':access?.role==='logistics'?'Logística':`Supervisión ${access?.zone||''}`;
}
