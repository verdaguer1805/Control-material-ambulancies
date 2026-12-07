-- Solo lectura de informes. No cambia incidencias, horas, móviles ni códigos.
begin;
set local lock_timeout='3s';
set local statement_timeout='15s';

create or replace function public.get_unit_inoperability_report_scope()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
 s public.admin_access_sessions%rowtype;
 allowed_lot text; lot_count integer; invalid_lot boolean;
begin
 select * into s from public.admin_access_sessions
 where user_id=auth.uid() and expires_at>now();
 if not found or s.role not in ('owner','supervisor','reports_viewer') then
  raise exception 'ADMIN_ROLE_ACCESS_DENIED';
 end if;
 if s.role='owner' then
  return jsonb_build_object('role',s.role,'lot',null,'zone',null);
 elsif s.role='reports_viewer' then
  select m.lot into allowed_lot from app_private.admin_lot_management m
  join app_private.admin_access_codes c on c.access_key=m.access_key and c.role=s.role
  where m.access_key=s.access_key;
  if nullif(btrim(allowed_lot),'') is null then raise exception 'REPORT_LOT_NOT_CONFIGURED'; end if;
 else
  if nullif(btrim(s.zone),'') is null then raise exception 'SCOPE_REQUIRED'; end if;
  allowed_lot:=nullif(btrim(to_jsonb(s)->>'lot'),'');
  if allowed_lot is null then
   select count(distinct w.lot),min(w.lot),coalesce(bool_or(w.lot is null or btrim(w.lot)=''),false)
   into lot_count,allowed_lot,invalid_lot from public.warehouses w where w.zone=s.zone;
   if lot_count<>1 or invalid_lot then raise exception 'REPORT_SCOPE_AMBIGUOUS'; end if;
  end if;
 end if;
 return jsonb_build_object('role',s.role,'lot',allowed_lot,'zone',case when s.role='supervisor' then s.zone else null end);
end $$;

create or replace function public.get_unit_inoperability_report(p_lot text,p_zone text,p_from timestamptz,p_to timestamptz,p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare scope jsonb; requested_zone text:=nullif(btrim(p_zone),'');
begin
 -- INOPERABILITY_SINGLE_SHEET_SCOPE_V1. Revalidate every page on the server.
 scope:=public.get_unit_inoperability_report_scope();
 if nullif(btrim(p_lot),'') is null then raise exception 'SCOPE_REQUIRED'; end if;
 if scope->>'lot' is not null and p_lot is distinct from scope->>'lot' then raise exception 'REPORT_LOT_ACCESS_DENIED'; end if;
 if scope->>'role'='supervisor' and requested_zone is distinct from scope->>'zone' then raise exception 'REPORT_ZONE_ACCESS_DENIED'; end if;
 if p_from is null or p_to is null or p_to<=p_from or p_offset is null or p_offset<0 then raise exception 'INVALID_REPORT_RANGE'; end if;
 return coalesce((select jsonb_agg(to_jsonb(r) order by r.started_at desc,r.unit,r.id)
 from (select * from public.unit_operability_incidents
 where lot=p_lot and (requested_zone is null or zone=requested_zone)
 and started_at>=p_from and started_at<p_to
 order by started_at desc,unit,id limit 1000 offset p_offset)r),'[]'::jsonb);
end $$;

revoke all on function public.get_unit_inoperability_report_scope(),public.get_unit_inoperability_report(text,text,timestamptz,timestamptz,integer) from public,anon,authenticated;
grant execute on function public.get_unit_inoperability_report_scope(),public.get_unit_inoperability_report(text,text,timestamptz,timestamptz,integer) to authenticated;
select to_regprocedure('public.get_unit_inoperability_report_scope()') is not null as inoperability_scope_ready,
 position('INOPERABILITY_SINGLE_SHEET_SCOPE_V1' in pg_get_functiondef('public.get_unit_inoperability_report(text,text,timestamptz,timestamptz,integer)'::regprocedure))>0 as inoperability_single_sheet_ready;
commit;
