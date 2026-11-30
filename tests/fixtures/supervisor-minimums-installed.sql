-- TEST FIXTURE ONLY. Do not run in production.
-- Exact six pg_get_functiondef definitions supplied by the user on 2026-11-30.
-- Source: diagnostic_minims, attachment a4d95181-01c1-4801-b63e-923fbd5ba9d0.
-- Only CRLF is normalized to LF and a terminating semicolon is added.

-- Diagnostic definition: public.admin_has_role(text[])
CREATE OR REPLACE FUNCTION public.admin_has_role(p_roles text[])
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1 from public.admin_access_sessions
    where user_id = auth.uid() and expires_at > now() and role = any(p_roles)
  );
$function$;

-- Diagnostic definition: public.require_admin_warehouse(text)
CREATE OR REPLACE FUNCTION public.require_admin_warehouse(p_warehouse_id text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$ declare v_zone text; begin
  select zone into v_zone from public.warehouses where id=p_warehouse_id;
  if v_zone is null or not public.admin_can_access_zone(v_zone) then raise exception 'ADMIN_ZONE_ACCESS_DENIED'; end if;
end; $function$;

-- Diagnostic definition: public.set_expansion_safety_percentages(text,jsonb)
CREATE OR REPLACE FUNCTION public.set_expansion_safety_percentages(p_warehouse_id text, p_items jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_updated integer; v_requested integer; v_material text;
begin
  if not public.admin_has_role(array['owner','logistics']) then raise exception 'ADMIN_ROLE_ACCESS_DENIED'; end if;
  perform public.require_admin_warehouse(p_warehouse_id);
  if not exists(select 1 from public.warehouses w join public.expansion_warehouse_weights x on x.warehouse_id=w.id
    where w.id=p_warehouse_id and w.kind='central' and w.lot='Lot 5 · Girona - Alt Maresme'
      and w.zone in ('Figueres','Girona','Blanes')) then raise exception 'SAFETY_PERCENTAGE_ONLY_EXPANSION_CENTRAL'; end if;
  if p_items is null or jsonb_typeof(p_items)<>'object' then raise exception 'INVALID_SAFETY_PERCENTAGES'; end if;
  if exists(select 1 from jsonb_each_text(p_items) i where i.value is null or i.value !~ '^\d+$') then raise exception 'INVALID_SAFETY_PERCENTAGE'; end if;
  if exists(select 1 from jsonb_each_text(p_items) i where i.value::numeric not between 0 and 200) then raise exception 'INVALID_SAFETY_PERCENTAGE'; end if;
  select count(*) into v_requested from jsonb_object_keys(p_items);
  update public.warehouse_inventory i set safety_percentage=j.value::integer,updated_at=now()
  from jsonb_each_text(p_items) j where i.warehouse_id=p_warehouse_id and i.material=j.key;
  get diagnostics v_updated=row_count;
  if v_updated<>v_requested then raise exception 'INVENTORY_ITEM_NOT_FOUND'; end if;
  for v_material in select jsonb_object_keys(p_items) order by 1 loop
    perform public.recalculate_expansion_central(p_warehouse_id,v_material);
  end loop;
  return v_updated;
end $function$;

-- Diagnostic definition: public.set_inventory_minimums_optimistic(text,jsonb,jsonb)
CREATE OR REPLACE FUNCTION public.set_inventory_minimums_optimistic(p_warehouse_id text, p_items jsonb, p_expected jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_updated integer;v_requested integer;
begin
 if not public.admin_has_role(array['owner','logistics'])then raise exception 'ADMIN_ROLE_ACCESS_DENIED';end if;
 if p_items is null or jsonb_typeof(p_items)<>'object' or p_expected is null or jsonb_typeof(p_expected)<>'object' then raise exception 'INVALID_MINIMUMS';end if;
 if exists(select 1 from jsonb_each_text(p_items)i where i.value!~'^\d+$' or i.value::numeric>2147483647)or exists(select 1 from jsonb_each_text(p_expected)i where i.value!~'^\d+$' or i.value::numeric>2147483647)then raise exception 'INVALID_MINIMUM';end if;
 perform public.require_admin_warehouse(p_warehouse_id);select count(*) into v_requested from jsonb_object_keys(p_items);
 if v_requested<>(select count(*) from jsonb_object_keys(p_expected))or exists(select 1 from jsonb_object_keys(p_items)k where not(p_expected?k))then raise exception 'INVALID_EXPECTED_INVENTORY';end if;
 perform 1 from public.warehouse_inventory w where w.warehouse_id=p_warehouse_id and w.material in(select jsonb_object_keys(p_items))order by w.material for update;
 if exists(select 1 from jsonb_each_text(p_expected)e join public.warehouse_inventory w on w.warehouse_id=p_warehouse_id and w.material=e.key where w.minimum_quantity<>e.value::integer)then raise exception 'INVENTORY_CONFLICT';end if;
 update public.warehouse_inventory w set minimum_quantity=i.value::integer,updated_at=now()from jsonb_each_text(p_items)i where w.warehouse_id=p_warehouse_id and w.material=i.key;get diagnostics v_updated=row_count;if v_updated<>v_requested then raise exception 'INVENTORY_ITEM_NOT_FOUND';end if;return v_updated;
end;$function$;

-- Diagnostic definition: public.set_inventory_safety_percentages(text,jsonb)
CREATE OR REPLACE FUNCTION public.set_inventory_safety_percentages(p_warehouse_id text, p_items jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_updated integer; v_requested integer; v_material text;
begin
 if not public.admin_has_role(array['owner','logistics']) then raise exception 'ADMIN_ROLE_ACCESS_DENIED'; end if;
 if p_warehouse_id <> 'lot5_olot_central' then raise exception 'SAFETY_PERCENTAGE_ONLY_CENTRAL'; end if;
 if p_items is null or jsonb_typeof(p_items) <> 'object' then raise exception 'INVALID_SAFETY_PERCENTAGES'; end if;
 if exists(select 1 from jsonb_each_text(p_items) item where item.value !~ '^\d+$' or item.value::integer not between 0 and 200) then raise exception 'INVALID_SAFETY_PERCENTAGE'; end if;
 select count(*) into v_requested from jsonb_object_keys(p_items);
 update public.warehouse_inventory inventory set safety_percentage=item.value::integer,updated_at=now()
 from jsonb_each_text(p_items) item where inventory.warehouse_id=p_warehouse_id and inventory.material=item.key;
 get diagnostics v_updated=row_count;
 if v_updated <> v_requested then raise exception 'INVENTORY_ITEM_NOT_FOUND'; end if;
 for v_material in select jsonb_object_keys(p_items) loop perform public.recalculate_olot_central_minimum(v_material); end loop;
 return v_updated;
end; $function$;

-- Diagnostic definition: public.set_safety_percentages_optimistic(text,jsonb,jsonb)
CREATE OR REPLACE FUNCTION public.set_safety_percentages_optimistic(p_warehouse_id text, p_items jsonb, p_expected jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_requested integer;v_result integer;
begin
 if not public.admin_has_role(array['owner','logistics'])then raise exception 'ADMIN_ROLE_ACCESS_DENIED';end if;
 if p_items is null or jsonb_typeof(p_items)<>'object' or p_expected is null or jsonb_typeof(p_expected)<>'object'then raise exception 'INVALID_SAFETY_PERCENTAGES';end if;
 if exists(select 1 from jsonb_each_text(p_items)i where i.value!~'^\d+$' or i.value::integer not between 0 and 200)or exists(select 1 from jsonb_each_text(p_expected)i where i.value!~'^\d+$' or i.value::integer not between 0 and 200)then raise exception 'INVALID_SAFETY_PERCENTAGE';end if;
 perform public.require_admin_warehouse(p_warehouse_id);select count(*)into v_requested from jsonb_object_keys(p_items);
 if v_requested<>(select count(*)from jsonb_object_keys(p_expected))or exists(select 1 from jsonb_object_keys(p_items)k where not(p_expected?k))then raise exception 'INVALID_EXPECTED_INVENTORY';end if;
 perform 1 from public.warehouse_inventory w where w.warehouse_id=p_warehouse_id and w.material in(select jsonb_object_keys(p_items))order by w.material for update;
 if exists(select 1 from jsonb_each_text(p_expected)e join public.warehouse_inventory w on w.warehouse_id=p_warehouse_id and w.material=e.key where w.safety_percentage<>e.value::integer)then raise exception 'INVENTORY_CONFLICT';end if;
 if p_warehouse_id='lot5_olot_central'then v_result:=public.set_inventory_safety_percentages(p_warehouse_id,p_items);else v_result:=public.set_expansion_safety_percentages(p_warehouse_id,p_items);end if;return v_result;
end;$function$;
