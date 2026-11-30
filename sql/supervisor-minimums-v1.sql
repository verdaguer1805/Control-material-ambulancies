-- Ejecutar COMPLETO en SQL Editor. No modifica existencias, mínimos ni sesiones.
-- Amplía únicamente la edición de mínimos/márgenes a supervisión, conservando
-- las fórmulas instaladas y las comprobaciones de edición simultánea.
begin;

create or replace function public.require_admin_minimum_warehouse(p_warehouse_id text)
returns void language plpgsql security definer set search_path='' as $$
declare
 v_session public.admin_access_sessions%rowtype;
 v_lot text; v_zone text; v_allowed_lot text; v_lot_count integer; v_invalid_lot boolean;
begin
 select * into v_session from public.admin_access_sessions
 where user_id=auth.uid() and expires_at>now();
 if not found then raise exception 'ADMIN_ACCESS_REQUIRED'; end if;
 if v_session.role not in ('owner','logistics','supervisor') then
  raise exception 'ADMIN_ROLE_ACCESS_DENIED';
 end if;
 -- Preserve the existing warehouse/zone authorization for every role.
 perform public.require_admin_warehouse(p_warehouse_id);
 if v_session.role in ('owner','logistics') then return; end if;
 select lot,zone into v_lot,v_zone from public.warehouses where id=p_warehouse_id;
 if v_zone is null or v_zone is distinct from v_session.zone then
  raise exception 'ADMIN_ZONE_ACCESS_DENIED';
 end if;
 if v_lot is null or btrim(v_lot)='' then raise exception 'ADMIN_MINIMUM_SCOPE_AMBIGUOUS'; end if;
 -- Compatible with existing zone-only sessions and a future explicit lot column.
 -- No new authorization registry and no hard-coded zones/lots.
 v_allowed_lot:=nullif(btrim(to_jsonb(v_session)->>'lot'),'');
 if v_allowed_lot is null then
  select count(distinct w.lot),min(w.lot),coalesce(bool_or(w.lot is null or btrim(w.lot)=''),false)
  into v_lot_count,v_allowed_lot,v_invalid_lot
  from public.warehouses w where w.zone=v_session.zone;
  if v_lot_count<>1 or v_invalid_lot then
   raise exception 'ADMIN_MINIMUM_SCOPE_AMBIGUOUS'
    using hint='La zona pertenece a varios lotes o no tiene un lote válido. Es necesario un permiso de supervisión con lote explícito.';
  end if;
 end if;
 if v_lot is distinct from v_allowed_lot then raise exception 'ADMIN_MINIMUM_ACCESS_DENIED'; end if;
end $$;
revoke all on function public.require_admin_minimum_warehouse(text) from public,anon,authenticated;

-- Patch only the known role guard. A different installed definition stops the
-- whole transaction for review instead of replacing operational formulas.
do $migration$
declare
 signature text; target regprocedure; definition text; old_guard text; matches integer;
 new_guard text:=$guard$if not public.admin_has_role(array['owner','logistics','supervisor']) then
  raise exception 'ADMIN_ROLE_ACCESS_DENIED';
 end if;
 perform public.require_admin_minimum_warehouse(p_warehouse_id); /* supervisor_minimums_v1 */$guard$;
begin
 -- The installed optimistic RPCs use "])then" without a space. PostgreSQL
 -- accepts both forms; match this verified formatting difference only.
 old_guard:=$pattern$if\s+not\s+public\.admin_has_role\(array\[\s*'owner'\s*,\s*'logistics'\s*\]\)\s*then\s+raise\s+exception\s+'ADMIN_ROLE_ACCESS_DENIED';\s*end\s+if;$pattern$;
 foreach signature in array array[
  'public.set_inventory_minimums_optimistic(text,jsonb,jsonb)',
  'public.set_safety_percentages_optimistic(text,jsonb,jsonb)',
  'public.set_inventory_safety_percentages(text,jsonb)',
  'public.set_expansion_safety_percentages(text,jsonb)'
 ] loop
  target:=to_regprocedure(signature);
  if target is null then raise exception 'MINIMUM_RPC_MISSING: %',signature; end if;
  if not (select p.prosecdef from pg_proc p where p.oid=target) then
   raise exception 'MINIMUM_RPC_SECURITY_REVIEW_REQUIRED: %',signature;
  end if;
  definition:=pg_get_functiondef(target);
  if position('/* supervisor_minimums_v1 */' in definition)>0 then
   -- Validate the complete installed guard, not a loose call substring which
   -- could still be present after that call was disabled with a line comment.
   if position(new_guard in definition)=0 then
    raise exception 'MINIMUM_RPC_SCOPE_REVIEW_REQUIRED: %',signature;
   end if;
   continue;
  end if;
  select count(*) into matches from regexp_matches(definition,old_guard,'gi');
  if matches<>1 then raise exception 'MINIMUM_RPC_DEFINITION_REVIEW_REQUIRED: %',signature; end if;
  execute regexp_replace(definition,old_guard,new_guard,'i');
 end loop;
end $migration$;

commit;

select
 position('/* supervisor_minimums_v1 */' in pg_get_functiondef('public.set_inventory_minimums_optimistic(text,jsonb,jsonb)'::regprocedure))>0 as supervisor_minimums_ready,
 position('/* supervisor_minimums_v1 */' in pg_get_functiondef('public.set_safety_percentages_optimistic(text,jsonb,jsonb)'::regprocedure))>0 as supervisor_safety_optimistic_ready,
 position('/* supervisor_minimums_v1 */' in pg_get_functiondef('public.set_inventory_safety_percentages(text,jsonb)'::regprocedure))>0 as supervisor_olot_safety_ready,
 position('/* supervisor_minimums_v1 */' in pg_get_functiondef('public.set_expansion_safety_percentages(text,jsonb)'::regprocedure))>0 as supervisor_expansion_safety_ready;
