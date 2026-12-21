-- Fix VIR checklist note validation.
-- The client payload is vir -> section -> material -> text.
-- This patch changes only the submit function; it does not touch data, stock,
-- assignments, authorizations or existing checklist submissions.
begin;
set local lock_timeout='3s';
set local statement_timeout='30s';

create or replace function public.submit_vir_checklist(
  p_id uuid,p_guard_code text,p_vehicle_label text,p_guard_started_at timestamptz,
  p_template_version text,p_answers jsonb,p_notes jsonb default '{}'::jsonb
) returns jsonb language plpgsql security definer set search_path='' as $$
declare d public.device_authorizations%rowtype;r public.vir_checklist_submissions%rowtype;
  v_zone text;v_local_start timestamp;v_guard_end timestamptz;v_received timestamptz:=clock_timestamp();
  v_catalog jsonb:=app_private.vir_checklist_catalog_v1();v_count integer;v_distinct integer;
begin
  select a.* into d from public.device_authorizations a
  join public.app_security_config c on c.singleton=true
  where a.user_id=auth.uid() and a.active and a.authorization_version=c.authorization_version
  for share of a;
  if not found then raise exception 'DEVICE_NOT_AUTHORIZED';end if;
  if exists(select 1 from public.auditor_devices where user_id=auth.uid() and active) then raise exception 'MOBILE_PROFILE_CONFLICT';end if;
  if d.unit !~* '^G3[0-9]+$' then raise exception 'VIR_UNIT_REQUIRED';end if;
  select f.reference_zone into v_zone from public.fleet_vehicle_registry f
  where f.lot=d.lot and f.vehicle=p_vehicle_label and f.reference_unit=d.unit;
  if v_zone is null then raise exception 'VIR_VEHICLE_NOT_REGISTERED';end if;
  if p_id is null or p_guard_started_at is null or coalesce(p_vehicle_label,'') !~ '^[0-9]{4}$'
    or coalesce(p_guard_code,'') !~ '^[0-9]{6}$' or p_template_version is distinct from 'VIR-v1'
    or jsonb_typeof(p_answers)<>'object' or jsonb_typeof(p_answers->'vir')<>'object'
    or jsonb_typeof(coalesce(p_notes,'{}'::jsonb))<>'object' then raise exception 'INVALID_VIR_CHECKLIST';end if;
  select count(*),count(distinct i.key) into v_count,v_distinct from jsonb_each(p_answers->'vir') s cross join lateral jsonb_each(s.value) i
  where jsonb_typeof(i.value)='string' and i.value #>> '{}' in ('ok','issue');
  if v_count<>jsonb_array_length(v_catalog) or v_distinct<>v_count
    or exists(select 1 from jsonb_array_elements(v_catalog) c
      where not exists(select 1 from jsonb_each(p_answers->'vir') s cross join lateral jsonb_each(s.value) i where i.key=c->>'label'))
  then raise exception 'INCOMPLETE_VIR_CHECKLIST';end if;
  if exists(select 1 from jsonb_each(p_answers->'vir') s cross join lateral jsonb_each(s.value) i
    where jsonb_typeof(i.value)<>'string' or i.value #>> '{}' not in ('ok','issue')
      or not exists(select 1 from jsonb_array_elements(v_catalog) c where c->>'label'=i.key))
  then raise exception 'INVALID_VIR_CATALOG';end if;
  if exists(select 1 from jsonb_each(coalesce(p_notes,'{}'::jsonb)) s
    where jsonb_typeof(s.value)<>'object')
    or exists(select 1 from jsonb_each(coalesce(p_notes,'{}'::jsonb)) s
      cross join lateral jsonb_each(s.value) n
      where jsonb_typeof(n.value)<>'object')
    or exists(select 1 from jsonb_each(coalesce(p_notes,'{}'::jsonb)) s
      cross join lateral jsonb_each(s.value) n
      cross join lateral jsonb_each(n.value) m
      where jsonb_typeof(m.value)<>'string' or length(m.value #>> '{}')>50)
  then raise exception 'INVALID_VIR_NOTE';end if;
  v_local_start:=p_guard_started_at at time zone 'Europe/Madrid';
  if to_char(v_local_start,'DDMMYY')<>p_guard_code or extract(hour from v_local_start) not in (7,8,9)
    or extract(minute from v_local_start)<>0 or extract(second from v_local_start)<>0 then raise exception 'INVALID_VIR_GUARD';end if;
  perform pg_advisory_xact_lock(hashtextextended(d.lot||':'||d.unit||':'||p_guard_code||':'||p_vehicle_label,0));
  select * into r from public.vir_checklist_submissions where id=p_id;
  if found then
    if r.submitted_by is distinct from auth.uid() or r.lot<>d.lot or r.zone<>v_zone or r.unit<>d.unit
      or r.vehicle_label<>p_vehicle_label or r.guard_code<>p_guard_code or r.guard_started_at<>p_guard_started_at
      or r.template_version<>p_template_version or r.answers<>p_answers or r.notes<>coalesce(p_notes,'{}'::jsonb)
    then raise exception 'VIR_SUBMISSION_CONFLICT';end if;
    update public.device_authorizations set last_seen_at=clock_timestamp() where user_id=auth.uid();
    return to_jsonb(r);
  end if;
  if exists(select 1 from public.vir_checklist_submissions where lot=d.lot and unit=d.unit and guard_code=p_guard_code and vehicle_label=p_vehicle_label)
  then raise exception 'VIR_CHECKLIST_ALREADY_SUBMITTED';end if;
  v_guard_end:=(case when extract(hour from v_local_start)=9 then date_trunc('day',v_local_start)+interval '21 hours' else v_local_start+interval '1 day' end) at time zone 'Europe/Madrid';
  if v_received>=v_guard_end-interval '1 hour' then raise exception 'CHECKLIST_GUARD_EXPIRED';end if;
  if v_received<p_guard_started_at-interval '1 hour' then raise exception 'CHECKLIST_GUARD_TOO_EARLY';end if;
  insert into public.vir_checklist_submissions(id,lot,zone,unit,vehicle_label,guard_code,guard_started_at,template_version,answers,notes,submitted_by,submitted_at,updated_at)
  values(p_id,d.lot,v_zone,d.unit,p_vehicle_label,p_guard_code,p_guard_started_at,p_template_version,p_answers,coalesce(p_notes,'{}'::jsonb),auth.uid(),v_received,v_received)
  returning * into r;
  update public.device_authorizations set last_seen_at=clock_timestamp() where user_id=auth.uid();
  return to_jsonb(r);
end $$;
revoke all on function public.submit_vir_checklist(uuid,text,text,timestamptz,text,jsonb,jsonb) from public,anon;
grant execute on function public.submit_vir_checklist(uuid,text,text,timestamptz,text,jsonb,jsonb) to authenticated;
commit;
