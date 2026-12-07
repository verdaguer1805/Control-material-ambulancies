-- Picornell: dispositivos e inventarios, SOLO en Lot 5. Ejecutar completo.
-- No cambia códigos, sesiones móviles, existencias ni históricos.
begin;
set local lock_timeout='3s';
set local statement_timeout='30s';

create table if not exists app_private.admin_lot_management (
 access_key text primary key references app_private.admin_access_codes(access_key),
 lot text not null check(btrim(lot)<>''),
 devices boolean not null default false,
 inventory boolean not null default false,
 updated_at timestamptz not null default now()
);
alter table app_private.admin_lot_management enable row level security;
revoke all on app_private.admin_lot_management from public,anon,authenticated;

-- Capacidad explícita; NO convierte reports_viewer en owner/supervisor.
create or replace function public.admin_managed_lot(p_capability text)
returns text language sql stable security definer set search_path='' as $$
 select m.lot from app_private.admin_lot_management m
 join app_private.admin_access_codes c on c.access_key=m.access_key and c.role='reports_viewer'
 join public.admin_access_sessions s on s.access_key=m.access_key and s.role=c.role
 where s.user_id=auth.uid() and s.expires_at>now()
 and case p_capability when 'devices' then m.devices when 'inventory' then m.inventory else false end;
$$;
revoke all on function public.admin_managed_lot(text) from public,anon;
grant execute on function public.admin_managed_lot(text) to authenticated;

create or replace function public.admin_manages_warehouse(p_warehouse_id text)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.warehouses w
 where w.id=p_warehouse_id and w.lot=public.admin_managed_lot('inventory'));
$$;
revoke all on function public.admin_manages_warehouse(text) from public,anon;
grant execute on function public.admin_manages_warehouse(text) to authenticated;

-- Conserva las implementaciones anteriores para revisión y recuperación.
create table if not exists app_private.lot_management_v1_backup (
 signature text primary key, definition text not null, saved_at timestamptz not null default now()
);
revoke all on app_private.lot_management_v1_backup from public,anon,authenticated;
create or replace function pg_temp.lot_management_patch(sig text,old_text text,new_text text)
returns void language plpgsql as $$
declare target regprocedure; def text; n integer;
begin
 target:=to_regprocedure(sig);
 if target is null then raise exception 'LOT_MANAGEMENT_FUNCTION_MISSING: %',sig; end if;
 if not (select prosecdef from pg_proc where oid=target) then raise exception 'LOT_MANAGEMENT_SECURITY_REVIEW: %',sig; end if;
 def:=pg_get_functiondef(target);
 if position(new_text in def)>0 then return; end if;
 n:=(length(def)-length(replace(def,old_text,'')))/length(old_text);
 if n<>1 then raise exception 'LOT_MANAGEMENT_DEFINITION_REVIEW: %',sig; end if;
 insert into app_private.lot_management_v1_backup(signature,definition) values(sig,def) on conflict do nothing;
 execute replace(def,old_text,new_text);
end $$;

select pg_temp.lot_management_patch('public.current_admin_access()',
 '''expires_at'',expires_at,',
 '''expires_at'',expires_at, ''management_lot'',coalesce(public.admin_managed_lot(''devices''),public.admin_managed_lot(''inventory'')), ''can_manage_devices'',public.admin_managed_lot(''devices'') is not null, ''can_manage_inventory'',public.admin_managed_lot(''inventory'') is not null,');

-- Inventarios: autorización en servidor y SELECT RLS limitado por lote.
select pg_temp.lot_management_patch('public.require_admin_warehouse(text)',
 'begin', 'begin /* LOT_MANAGEMENT_WAREHOUSE_V1 */ if public.admin_manages_warehouse(p_warehouse_id) then return; end if;');
select pg_temp.lot_management_patch('public.require_admin_minimum_warehouse(text)',
 'begin', 'begin /* LOT_MANAGEMENT_MINIMUM_V1 */ if public.admin_manages_warehouse(p_warehouse_id) then return; end if;');

do $$ declare sig text; begin
 foreach sig in array array[
 'public.set_inventory_minimums_optimistic(text,jsonb,jsonb)',
 'public.set_safety_percentages_optimistic(text,jsonb,jsonb)',
 'public.set_inventory_safety_percentages(text,jsonb)',
 'public.set_expansion_safety_percentages(text,jsonb)'] loop
 perform pg_temp.lot_management_patch(sig,
 'if not public.admin_has_role(array[''owner'',''logistics'',''supervisor'']) then',
 'if not public.admin_has_role(array[''owner'',''logistics'',''supervisor'']) and not public.admin_manages_warehouse(p_warehouse_id) then');
 end loop;
end $$;
select pg_temp.lot_management_patch('public.receive_central_stock_role_impl(text,jsonb)',
 'v_role is null or v_role not in (''owner'',''logistics'',''supervisor'')',
 '(v_role is null or v_role not in (''owner'',''logistics'',''supervisor'')) and not public.admin_manages_warehouse(p_warehouse_id)');
select pg_temp.lot_management_patch('public.confirm_warehouse_replenishment(uuid,text,text,text,text,jsonb)',
 's.role is null or s.role not in (''owner'',''logistics'',''supervisor'')',
 '(s.role is null or s.role not in (''owner'',''logistics'',''supervisor'')) and not coalesce(p_lot=public.admin_managed_lot(''inventory''),false)');

drop policy if exists "Lot management warehouse reads" on public.warehouses;
create policy "Lot management warehouse reads" on public.warehouses for select to authenticated
 using(lot=public.admin_managed_lot('inventory'));
drop policy if exists "Lot management inventory reads" on public.warehouse_inventory;
create policy "Lot management inventory reads" on public.warehouse_inventory for select to authenticated
 using(public.admin_manages_warehouse(warehouse_id));
drop policy if exists "Lot management movement reads" on public.stock_movements;
create policy "Lot management movement reads" on public.stock_movements for select to authenticated
 using(public.admin_manages_warehouse(warehouse_id));
drop policy if exists "Lot management assignment reads" on public.unit_warehouse_assignments;
create policy "Lot management assignment reads" on public.unit_warehouse_assignments for select to authenticated
 using(public.admin_manages_warehouse(warehouse_id));

-- Listados filtrados EN EL SERVIDOR, antes de devolver datos al navegador.
select pg_temp.lot_management_patch('public.list_authorized_devices_for_admin()',
 'if not public.admin_has_role(array[''owner'']) then',
 'if not public.admin_has_role(array[''owner'']) and public.admin_managed_lot(''devices'') is null then');
select pg_temp.lot_management_patch('public.list_authorized_devices_for_admin()',
 'from public.device_authorizations d)',
 'from public.device_authorizations d where public.admin_has_role(array[''owner'']) or d.lot=public.admin_managed_lot(''devices''))');
select pg_temp.lot_management_patch('public.list_device_authorization_audit_for_admin()',
 'if not public.admin_has_role(array[''owner'']) then',
 'if not public.admin_has_role(array[''owner'']) and public.admin_managed_lot(''devices'') is null then');
select pg_temp.lot_management_patch('public.list_device_authorization_audit_for_admin()',
 'from public.device_authorization_audit a order by',
 'from public.device_authorization_audit a where public.admin_has_role(array[''owner'']) or a.lot=public.admin_managed_lot(''devices'') order by');

-- Se modifica la implementación privada. Los wrappers SERIALIZED siguen intactos.
select pg_temp.lot_management_patch('app_private.mobile_v1_revoke_authorized_device_for_admin(uuid)',
 'if not public.admin_has_role(array[''owner'']) then',
 'perform 1 from public.device_authorizations where user_id=p_user_id for update; /* LOT_MANAGEMENT_DEVICE_V1 */ if not public.admin_has_role(array[''owner'']) and not exists(select 1 from public.device_authorizations d where d.user_id=p_user_id and d.lot=public.admin_managed_lot(''devices'')) then');

select pg_temp.lot_management_patch('public.list_mobile_auditors()',
 'if not coalesce(public.admin_has_role(array[''owner'',''supervisor'']),false) then',
 'if not coalesce(public.admin_has_role(array[''owner'',''supervisor'']),false) and public.admin_managed_lot(''devices'') is null then');
select pg_temp.lot_management_patch('public.list_mobile_auditors()',
 'where public.admin_can_access_zone(p.zone)',
 'where (public.admin_can_access_zone(p.zone) or p.lot=public.admin_managed_lot(''devices''))');
do $$ declare sig text; begin
 foreach sig in array array[
 'app_private.mobile_v1_revoke_mobile_auditor(uuid)',
 'app_private.mobile_v1_revoke_mobile_auditor_checked(uuid,integer,timestamp with time zone)'] loop
 perform pg_temp.lot_management_patch(sig,
 'if not coalesce(public.admin_has_role(array[''owner'',''supervisor'']),false) then',
 'if not coalesce(public.admin_has_role(array[''owner'',''supervisor'']),false) and public.admin_managed_lot(''devices'') is null then');
 perform pg_temp.lot_management_patch(sig,
 'not coalesce(public.admin_can_access_zone(old.zone),false)',
 'not (coalesce(public.admin_can_access_zone(old.zone),false) or coalesce(old.lot=public.admin_managed_lot(''devices''),false))');
 end loop;
end $$;

-- Conserva nombre/rol reales en los nuevos movimientos, no cambia históricos.
select pg_temp.lot_management_patch('app_private.stamp_admin_movement_name()',
 'when s.role=''owner'' then ''Propietario''',
 'when s.role=''reports_viewer'' and public.admin_manages_warehouse(new.warehouse_id) then ''SOTS-CAP ''||upper(s.access_key) when s.role=''owner'' then ''Propietario''');

do $$ begin
 if not exists(select 1 from app_private.admin_access_codes where access_key='picornell' and role='reports_viewer') then
 raise exception 'PICORNELL_PROFILE_REVIEW_REQUIRED'; end if;
 if exists(select 1 from app_private.admin_lot_management where access_key='picornell' and lot<>'Lot 5 · Girona - Alt Maresme') then
 raise exception 'PICORNELL_EXISTING_SCOPE_REVIEW_REQUIRED'; end if;
 if position('MOBILE_PROFILE_SERIALIZED_V1' in pg_get_functiondef('public.revoke_authorized_device_for_admin(uuid)'::regprocedure))=0
 or position('MOBILE_PROFILE_SERIALIZED_V1' in pg_get_functiondef('public.revoke_mobile_auditor_checked(uuid,integer,timestamp with time zone)'::regprocedure))=0 then
 raise exception 'MOBILE_PROFILE_PROTECTION_MISSING'; end if;
 insert into app_private.admin_lot_management(access_key,lot,devices,inventory)
 values('picornell','Lot 5 · Girona - Alt Maresme',true,true)
 on conflict(access_key) do update set devices=true,inventory=true,updated_at=now();
end $$;
commit;
select devices and lot='Lot 5 · Girona - Alt Maresme' as picornell_devices_lot5_ready,
 inventory and lot='Lot 5 · Girona - Alt Maresme' as picornell_inventory_lot5_ready,
 not exists(select 1 from app_private.admin_access_codes where access_key='picornell' and role='owner') as picornell_not_owner
from app_private.admin_lot_management where access_key='picornell';
