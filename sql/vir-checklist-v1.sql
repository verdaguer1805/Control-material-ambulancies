-- VIR: checklist aditivo para unidades G3 (VIR 4x4).
-- No modifica stock, almacenes, asignaciones ni checklists ya enviados.
-- Ejecutar completo en Supabase antes de publicar la interfaz VIR.
begin;
set local lock_timeout='3s';
set local statement_timeout='30s';

create table if not exists public.vir_checklist_submissions (
  id uuid primary key,
  lot text not null,
  zone text not null,
  unit text not null,
  vehicle_label text not null check(vehicle_label ~ '^[0-9]{4}$'),
  guard_code text not null,
  guard_started_at timestamptz not null,
  template_version text not null,
  answers jsonb not null,
  notes jsonb not null default '{}'::jsonb,
  submitted_by uuid not null references auth.users(id),
  submitted_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  unique(lot,unit,guard_code,vehicle_label)
);
create index if not exists vir_checklist_scope_date on public.vir_checklist_submissions(lot,zone,guard_started_at desc);
alter table public.vir_checklist_submissions enable row level security;
revoke all on public.vir_checklist_submissions from public,anon,authenticated;

create or replace function app_private.vir_checklist_catalog_v1()
returns jsonb language sql immutable set search_path='' as $catalog$
  select '[
    {"id":"vir-posterior-1-material","label":"Maleta IMA","section":"Parte posterior"},
    {"id":"vir-posterior-2-material","label":"Maleta pediatría","section":"Parte posterior"},
    {"id":"vir-posterior-3-material","label":"Maleta respiratoria","section":"Parte posterior"},
    {"id":"vir-posterior-4-material","label":"Maleta trauma","section":"Parte posterior"},
    {"id":"vir-posterior-5-material","label":"LUCAS","section":"Parte posterior"},
    {"id":"vir-posterior-6-material","label":"Maleta de intervención","section":"Parte posterior"},
    {"id":"vir-posterior-7-schiller","label":"Schiller","section":"Parte posterior"},
    {"id":"vir-posterior-7-respirador","label":"Respirador","section":"Parte posterior"},
    {"id":"vir-posterior-7-aspirador","label":"Aspirador de secreciones","section":"Parte posterior"},
    {"id":"vir-posterior-7-dea","label":"Parches DEA conectados","section":"Parte posterior","group":"Bolsillo central"},
    {"id":"vir-posterior-7-des","label":"Parches DES adulto + pediátrico","section":"Parte posterior","group":"Bolsillo central"},
    {"id":"vir-posterior-7-ecg","label":"Parche ECG","section":"Parte posterior","group":"Bolsillo central"},
    {"id":"vir-posterior-7-gillette","label":"Gillette","section":"Parte posterior","group":"Bolsillo central"},
    {"id":"vir-posterior-7-ecg12","label":"ECG 12 derivaciones","section":"Parte posterior","group":"Bolsillo lateral derecho"},
    {"id":"vir-posterior-7-pulsi","label":"Pulsi","section":"Parte posterior","group":"Bolsillo lateral derecho"},
    {"id":"vir-posterior-7-capno","label":"Sensor capnógrafo","section":"Parte posterior","group":"Bolsillo lateral derecho"},
    {"id":"vir-posterior-7-trueta","label":"Tarjeta acceso Trueta","section":"Parte posterior","group":"Bolsillo lateral derecho"},
    {"id":"vir-posterior-7-manguito-pedi","label":"Manguito pediátrico","section":"Parte posterior","group":"Bolsillo lateral izquierdo"},
    {"id":"vir-posterior-7-manguito-m","label":"Manguito normal talla M","section":"Parte posterior","group":"Bolsillo lateral izquierdo"},
    {"id":"vir-posterior-7-manguito-obeso","label":"Manguito obesos","section":"Parte posterior","group":"Bolsillo lateral izquierdo"},
    {"id":"vir-posterior-8-impresora","label":"Impresora portátil","section":"Parte posterior"},
    {"id":"vir-posterior-8-analitica","label":"Analítica seca","section":"Parte posterior"},
    {"id":"vir-posterior-8-cargadores","label":"Cargadores","section":"Parte posterior"},
    {"id":"vir-posterior-8-bomba","label":"Bomba de perfusión + soporte","section":"Parte posterior"},
    {"id":"vir-posterior-8-nebulizador","label":"Nebulizador de malla","section":"Parte posterior"},
    {"id":"vir-sillon-1-martillo","label":"Martillo cortacinturones","section":"Detrás del sillón asistencial"},
    {"id":"vir-sillon-1-pata","label":"Pata de cabra","section":"Detrás del sillón asistencial"},
    {"id":"vir-sillon-1-cizalla","label":"Cizalla","section":"Detrás del sillón asistencial"},
    {"id":"vir-asistencial-1-nevera","label":"Nevera","section":"Parte asistencial"},
    {"id":"vir-cabina-1-tarjeta-gasoil","label":"Tarjeta gasoil","section":"Cabina de conducción"},
    {"id":"vir-cabina-2-parte-accidentes","label":"Parte de accidentes","section":"Cabina de conducción"},
    {"id":"vir-cabina-3-hoja-reclamaciones","label":"Hoja de reclamaciones","section":"Cabina de conducción"},
    {"id":"vir-cabina-5-seguro-coche","label":"Seguro del coche","section":"Cabina de conducción"},
    {"id":"vir-cabina-6-certificacion-sanitaria","label":"Certificación sanitaria","section":"Cabina de conducción"},
    {"id":"vir-cabina-7-hoja-limpieza","label":"Hoja de limpieza","section":"Cabina de conducción"},
    {"id":"vir-cabina-8-lote-cono","label":"Linterna + cono","section":"Cabina de conducción"},
    {"id":"vir-cabina-9-baterias-sepura","label":"Baterías Sepura · 2 unidades","section":"Cabina de conducción"},
    {"id":"vir-cabina-10-cargadores","label":"Cargadores · 2 unidades","section":"Cabina de conducción"},
    {"id":"vir-cabina-11-tablet-cargador","label":"Tablet + cargador","section":"Cabina de conducción"},
    {"id":"vir-cabina-12-telefono-unidad","label":"Teléfono de la unidad","section":"Cabina de conducción"}
  ]'::jsonb;
$catalog$;
revoke all on function app_private.vir_checklist_catalog_v1() from public,anon,authenticated;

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
  -- Notes mirror the answer shape: vir -> section -> material -> text.
  -- Validate the material values, not the intermediate section objects.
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

create or replace function public.get_vir_checklists_report(p_lot text,p_zone text,p_from date,p_to date)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null or not public.admin_can_read_reports_zone(p_zone) then raise exception 'ADMIN_ZONE_ACCESS_DENIED';end if;
  if nullif(trim(p_lot),'') is null or nullif(trim(p_zone),'') is null or p_from is null or p_to is null or p_from>p_to or p_to-p_from>366 then raise exception 'INVALID_REPORT_SCOPE';end if;
  return coalesce((select jsonb_agg(to_jsonb(r) order by r.guard_started_at desc,r.unit)
    from public.vir_checklist_submissions r where r.lot=p_lot and r.zone=p_zone
      and r.guard_started_at>=(p_from::timestamp at time zone 'Europe/Madrid')
      and r.guard_started_at<((p_to+1)::timestamp at time zone 'Europe/Madrid')),'[]'::jsonb);
end $$;
revoke all on function public.get_vir_checklists_report(text,text,date,date) from public,anon;
grant execute on function public.get_vir_checklists_report(text,text,date,date) to authenticated;

select to_regprocedure('public.submit_vir_checklist(uuid,text,text,timestamptz,text,jsonb,jsonb)') is not null as vir_units_ready,
  to_regprocedure('public.get_vir_checklists_report(text,text,date,date)') is not null as vir_reports_ready,
  jsonb_array_length(app_private.vir_checklist_catalog_v1())=40 as vir_catalog_ready,
  not exists(select 1 from jsonb_array_elements(app_private.vir_checklist_catalog_v1()) item where item->>'id'='vir-cabina-4-tarjeta-trueta') as vir_cabina_trueta_removed;
commit;
