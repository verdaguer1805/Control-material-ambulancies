-- ADDITIVE, READ-ONLY RPC. Review locally first; user executes in Supabase.
-- Does not replace existing RPCs or modify incidents, permissions, fleet,
-- stock, checklists or assignments. Old clients keep their existing response.
begin;
create or replace function public.get_my_unit_operability_status(p_expected_lot text,p_expected_unit text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare ctx jsonb; active_record jsonb;
begin
  -- Reuse the installed authorization/scope checks; never bypass revocation.
  ctx:=app_private.require_operability_unit(p_expected_lot,p_expected_unit);
  select to_jsonb(i)-'plate' into active_record
  from public.unit_operability_incidents i
  where i.lot=p_expected_lot and i.unit=p_expected_unit and i.ended_at is null;
  return ctx||jsonb_build_object('verified',true,'active',active_record);
end $$;
revoke all on function public.get_my_unit_operability_status(text,text) from public,anon;
grant execute on function public.get_my_unit_operability_status(text,text) to authenticated;
commit;
select to_regprocedure('public.get_my_unit_operability_status(text,text)') is not null as operability_light_read_ready;
