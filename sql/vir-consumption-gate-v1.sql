-- VIR/G2/G3 mobiles remain available for checklist and operability only.
-- Their consumption path stays present for a future, explicit activation, but
-- this gate prevents stale clients from entering it during authorization.
-- No assignments, incidents, checklists or inventory rows are deleted.
begin;

create or replace function public.require_single_consumption_device(p_unit text,p_lot text)
returns timestamptz language plpgsql security definer set search_path='' as $$
declare v_activation timestamptz; v_count integer;
begin
  if upper(trim(coalesce(p_unit,''))) ~ '^G[23]' then
    raise exception 'UNIT_EXTERNAL_STOCK';
  end if;
  if exists(
    select 1
    from public.non_stock_units r
    where r.lot=p_lot and r.unit=p_unit and r.active
  ) then
    raise exception 'UNIT_EXTERNAL_STOCK';
  end if;
  perform 1 from public.app_security_config where singleton=true for share;
  perform 1 from public.device_authorizations where unit=p_unit and lot=p_lot order by user_id for update;
  select d.activated_at into v_activation
  from public.device_authorizations d
  join public.app_security_config c on c.singleton=true
  where d.user_id=auth.uid() and d.unit=p_unit and d.lot=p_lot
    and d.active and d.authorization_version=c.authorization_version;
  if not found then raise exception 'DEVICE_NOT_AUTHORIZED'; end if;
  select count(*) into v_count
  from public.device_authorizations d
  join public.app_security_config c on c.singleton=true
  where d.unit=p_unit and d.lot=p_lot and d.active
    and d.authorization_version=c.authorization_version;
  if v_count<>1 then raise exception 'MULTIPLE_ACTIVE_DEVICES'; end if;
  if not exists(
    select 1
    from public.unit_warehouse_assignments a
    join public.warehouses w on w.id=a.warehouse_id
    where a.unit=p_unit and w.lot=p_lot
  ) then raise exception 'UNIT_WAREHOUSE_NOT_CONFIGURED'; end if;
  return v_activation;
end $$;

revoke all on function public.require_single_consumption_device(text,text) from public,anon,authenticated;
grant execute on function public.require_single_consumption_device(text,text) to authenticated;
commit;
