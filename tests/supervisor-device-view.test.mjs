import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {canViewDevices,deviceListRpc,supervisorDeviceRows} from '../src/supervisor-device-view.mjs';
import {canManageDevices} from '../src/admin-report-access.mjs';

test('supervisors can view, never manage; owner and lot delegation unchanged',()=>{
 for(const lot of ['Lot 5','Lot 7','Lot 10']) for(const zone of ['Girona','Olot','Figueres','Blanes']) {
  const access={role:'supervisor',lot,zone};
  assert.equal(canViewDevices(access),true);
  assert.equal(canManageDevices(access),false);
  assert.equal(deviceListRpc(access),'list_active_devices_for_supervisor');
  const rows=[{unit:'T1',lot,zone,active:true,service:'TSNU'},
   {unit:'G1',lot,zone,active:true,service:'TSU'},
   {unit:'G2',lot,zone,active:false,service:'TSU'},
   {unit:'G3',lot:'other',zone,active:true,service:'TSU'},
   {unit:'G4',lot,zone:'other',active:true,service:'TSU'}];
  assert.deepEqual(supervisorDeviceRows(rows,access).map(r=>r.unit),['G1','T1']);
  assert.deepEqual(supervisorDeviceRows(rows,access,'TSNU').map(r=>r.unit),['T1']);
  assert.deepEqual(supervisorDeviceRows(rows,access,'TSU').map(r=>r.unit),['G1']);
 }
 for(const access of [{role:'owner'},{role:'reports_viewer',management_lot:'Lot 5',can_manage_devices:true}]) {
  assert.equal(canViewDevices(access),true);assert.equal(canManageDevices(access),true);
  assert.equal(deviceListRpc(access),'list_authorized_devices_for_admin');
 }
 for(const access of [null,{}, {role:'supervisor'}, {role:'logistics'},{role:'reports_viewer'}]) assert.equal(canViewDevices(access),false);
});

test('same modal with no revoke/history controls for supervisor and guarded handlers',()=>{
 const source=readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8');
 assert.match(source,/adminCanManageDevices && device.active && <button className="danger"/);
 assert.match(source,/async function revokeAuthorizedDevice\(device\) \{\s*if \(!canManageDevices\(adminAccess\)\) return;/);
 assert.match(source,/adminCanManageDevices && <button[^\n]*Historial de autorizaciones/);
 assert.match(source,/Ver dispositivos activos/);
 const sql=readFileSync(new URL('../sql/supervisor-device-readonly-v1.sql',import.meta.url),'utf8');
 assert.doesNotMatch(sql,/create or replace function [^\n]*revoke_|update public\.|delete from|insert into/i);
});
