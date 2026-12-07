-- Supervisores: consulta de dispositivos activos de SU lote/zona.
-- No modifica autorizaciones, códigos, asignaciones, inventarios ni históricos.
-- No amplía permisos de revocación ni sustituye las funciones del propietario.
begin;
set local lock_timeout='3s';
set local statement_timeout='15s';

create or replace function public.list_active_devices_for_supervisor()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
 s public.admin_access_sessions%rowtype;
 allowed_lot text; lot_count integer; invalid_lot boolean;
begin
 select * into s from public.admin_access_sessions
 where user_id=auth.uid() and expires_at>now();
 if not found or s.role is distinct from 'supervisor' or nullif(btrim(s.zone),'') is null then
  raise exception 'ADMIN_ROLE_ACCESS_DENIED';
 end if;
 -- Legacy sessions identify a zone; never guess across multiple lots.
 allowed_lot:=nullif(btrim(to_jsonb(s)->>'lot'),'');
 if allowed_lot is null then
  select count(distinct w.lot),min(w.lot),coalesce(bool_or(w.lot is null or btrim(w.lot)=''),false)
  into lot_count,allowed_lot,invalid_lot from public.warehouses w where w.zone=s.zone;
  if lot_count<>1 or invalid_lot then raise exception 'SUPERVISOR_DEVICE_SCOPE_AMBIGUOUS'; end if;
 end if;
 return coalesce((
  with assignments as (
   select a.lot,a.unit,a.zone from public.tsnu_unit_assignments a where a.lot=allowed_lot
   union select t.lot,t.unit,t.zone from public.tsnu_units t where t.lot=allowed_lot and t.active
   union select w.lot,a.unit,w.zone from public.unit_warehouse_assignments a
     join public.warehouses w on w.id=a.warehouse_id where w.lot=allowed_lot
  ), scoped as (
   select lot,unit,min(zone) as zone from assignments group by lot,unit
   having count(distinct zone)=1 and bool_and(zone is not null) and min(zone)=s.zone
  )
  select jsonb_agg(jsonb_build_object(
   'user_id',d.user_id,'device_id',upper(right(replace(d.user_id::text,'-',''),8)),
   'unit',d.unit,'lot',d.lot,'zone',z.zone,'active',true,
   'service',case when exists(select 1 from public.tsnu_units t where t.lot=d.lot and t.unit=d.unit and t.active) then 'TSNU' else 'TSU' end,
   'activated_at',d.activated_at,'last_seen_at',d.last_seen_at
  ) order by d.unit)
  from public.device_authorizations d join scoped z on z.lot=d.lot and z.unit=d.unit
  where d.active and d.lot=allowed_lot
   and exists(select 1 from public.app_security_config c where c.singleton and c.authorization_version=d.authorization_version)
   and d.unit not ilike 'Material Supervisor%'
 ),'[]'::jsonb);
end $$;
revoke all on function public.list_active_devices_for_supervisor() from public,anon,authenticated;
grant execute on function public.list_active_devices_for_supervisor() to authenticated;

select to_regprocedure('public.list_active_devices_for_supervisor()') is not null as supervisor_devices_readonly_ready;
commit;
