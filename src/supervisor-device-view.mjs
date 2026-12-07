import {canManageDevices} from './admin-report-access.mjs';

export const isSupervisorDeviceView = access => access?.role === 'supervisor' && !!access?.zone;
export const canViewDevices = access => canManageDevices(access) || isSupervisorDeviceView(access);
export const deviceListRpc = access => isSupervisorDeviceView(access)
  ? 'list_active_devices_for_supervisor' : 'list_authorized_devices_for_admin';

// Supervisor rows are scoped by the server, not by the editable selectors.
export function supervisorDeviceRows(rows, access, service = 'all') {
  if (!isSupervisorDeviceView(access)) return [];
  return rows.filter(row => row.active === true && row.zone === access.zone &&
    (!access.lot || row.lot === access.lot) &&
    (service === 'all' || row.service === service))
    .sort((a,b) => a.unit.localeCompare(b.unit, 'es', {numeric:true}));
}
