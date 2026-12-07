// Deterministic bundle: one atomic transaction for the two reviewed migrations.
import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const root=new URL('../',import.meta.url),read=p=>readFileSync(new URL(p,root),'utf8');
const management=read('sql/picornell-lot5-management-v1.sql');
const units=read('sql/tsnu-blanes-2026-12-07.sql');
const body=sql=>sql.slice(sql.indexOf('begin;')+6,sql.lastIndexOf('commit;')).trim();
const final=`select
 (select devices and lot='Lot 5 · Girona - Alt Maresme' from app_private.admin_lot_management where access_key='picornell') as picornell_devices_lot5_ready,
 (select inventory and lot='Lot 5 · Girona - Alt Maresme' from app_private.admin_lot_management where access_key='picornell') as picornell_inventory_lot5_ready,
 (select role='reports_viewer' from app_private.admin_access_codes where access_key='picornell') as picornell_not_owner,
 (select count(*)=3 from public.tsnu_units where lot='Lot 5 · Girona - Alt Maresme' and zone='Blanes' and active and unit in ('K1351','K1358','K1359')) as blanes_three_units_ready,
 (select count(*)=3 from public.tsnu_unit_assignments where lot='Lot 5 · Girona - Alt Maresme' and zone='Blanes' and warehouse_id='lot5_blanes_central' and checklist_version='tsnu-k-v3' and unit in ('K1351','K1358','K1359')) as blanes_warehouse_ready;`;
const bundle=`-- EJECUTAR COMPLETO. Picornell: gestión Lot 5 + K1351/K1358/K1359 en Blanes.
-- Una transacción: si falla una comprobación, no se aplica ningún cambio.
-- No cambia códigos, existencias, trabajos empezados ni históricos.
begin;
${body(management)}

${body(units)}
commit;
${final}
`;
writeFileSync(new URL('sql/picornell-and-blanes-2026-12-07.sql',root),bundle);
// Read-only compatibility check against the definitions actually installed.
const specs=[...management.matchAll(/select pg_temp\.lot_management_patch\('((?:''|[^'])*)',\s*'((?:''|[^'])*)',\s*'((?:''|[^'])*)'\);/g)]
 .map(m=>m.slice(1).map(s=>s.replaceAll("''","'")));
for(const name of ['set_inventory_minimums_optimistic(text,jsonb,jsonb)','set_safety_percentages_optimistic(text,jsonb,jsonb)','set_inventory_safety_percentages(text,jsonb)','set_expansion_safety_percentages(text,jsonb)'])specs.push(['public.'+name,"if not public.admin_has_role(array['owner','logistics','supervisor']) then","if not public.admin_has_role(array['owner','logistics','supervisor']) and not public.admin_manages_warehouse(p_warehouse_id) then"]);
for(const sig of ['app_private.mobile_v1_revoke_mobile_auditor(uuid)','app_private.mobile_v1_revoke_mobile_auditor_checked(uuid,integer,timestamp with time zone)']){
 specs.push([sig,"if not coalesce(public.admin_has_role(array['owner','supervisor']),false) then","if not coalesce(public.admin_has_role(array['owner','supervisor']),false) and public.admin_managed_lot('devices') is null then"]);
 specs.push([sig,'not coalesce(public.admin_can_access_zone(old.zone),false)',"not (coalesce(public.admin_can_access_zone(old.zone),false) or coalesce(old.lot=public.admin_managed_lot('devices'),false))"]);
}
const quote=s=>"'"+s.replaceAll("'","''")+"'";
const preflight=`begin read only;
set local statement_timeout='10s';
with specs(signature,old_text,new_text) as (values
${specs.map(s=>'('+s.map(quote).join(',')+')').join(',\n')}
), checked as (select *,pg_get_functiondef(to_regprocedure(signature)) as def from specs)
select count(*) as comprovacions,
 bool_and(coalesce(position(new_text in def)>0 or (length(def)-length(replace(def,old_text,'')))/length(old_text)=1,false)) as definitions_compatible,
 jsonb_agg(signature) filter(where not coalesce(position(new_text in def)>0 or (length(def)-length(replace(def,old_text,'')))/length(old_text)=1,false)) as revisar
from checked;
rollback;`;
writeFileSync(new URL('tmp/picornell-preflight.sql',root),preflight);
console.log(fileURLToPath(new URL('sql/picornell-and-blanes-2026-12-07.sql',root)));
console.log(`${specs.length} read-only preflight checks; bundle ${bundle.length} characters`);
