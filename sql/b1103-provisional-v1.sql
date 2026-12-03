-- B1103: checklist provisional de 31 punts + central de Figueres.
-- No canvia permisos de mobils, historics, altres unitats ni existencies.
begin;
set local lock_timeout='3s';
set local statement_timeout='15s';

do $migration$
declare
 v_definition text;
 v_anchor constant text := 'v_family:=public.tsnu_checklist_family(v_shift.unit);';
 v_branch constant text := $branch$
 -- B1103_PROVISIONAL_V1: after ownership, replay and open-shift checks.
 if v_shift.unit='B1103' then
  select array_agg('B1103 · ' || z.title || ' · Punto ' || n::text || ' · Pendiente · 1 unidad')
  into v_required
  from (values ('Lateral izquierdo exterior',2),('Zona posterior',2),
   ('Lateral derecho · Silla',1),('Lateral derecho · Armario',8),
   ('Lateral izquierdo interior',18)) z(title,points)
  cross join lateral generate_series(1,z.points) n;
  if exists(select 1 from unnest(v_required) x where coalesce(p_answers->>x,'') not in ('ok','issue'))
  or exists(select 1 from jsonb_object_keys(p_answers) x where not (x=any(v_required)))
  then raise exception 'INCOMPLETE_CHECKLIST'; end if;
  update public.tsnu_shift_sessions set checklist_answers=p_answers,
   checklist_submitted_at=coalesce(checklist_submitted_at,now()),
   checklist_version='tsnu-b1103-provisional-v1'
  where id=p_shift_id returning * into v_shift;
  return to_jsonb(v_shift);
 end if;
 $branch$;
begin
 select pg_get_functiondef('public.submit_tsnu_checklist(uuid,jsonb)'::regprocedure) into v_definition;
 if position('B1103_PROVISIONAL_V1' in v_definition)=0 then
  if position('v_shift.user_id is distinct from auth.uid()' in v_definition)=0
   or position('auth.uid() is null' in v_definition)=0
   or position('CHECKLIST_ALREADY_SUBMITTED' in v_definition)=0
   or position('if v_shift.ended_at is not null then raise exception ''INVALID_OPEN_SHIFT''; end if;' in v_definition)=0
   or position('v_required text[]' in v_definition)=0
   or array_length(string_to_array(v_definition,v_anchor),1)<>2
   or position(v_anchor in v_definition)<position('if v_shift.ended_at is not null' in v_definition)
  then raise exception 'B1103_FUNCTION_REVIEW_REQUIRED_NO_CHANGES'; end if;
  execute replace(v_definition,v_anchor,v_branch || v_anchor);
 end if;

 -- Refuse any unexpected assignment; do not move a working mobile/shift.
 perform 1 from public.tsnu_units where unit='B1103' for update;
 if (select count(*) from public.tsnu_units where upper(btrim(unit))='B1103')<>1
 or not exists(select 1 from public.tsnu_units where unit='B1103'
  and lot='Lot 5 · Girona - Alt Maresme' and zone='Figueres')
 or not exists(select 1 from public.warehouses where id='lot5_figueres_central'
  and lot='Lot 5 · Girona - Alt Maresme' and zone='Figueres' and kind='central')
 then raise exception 'B1103_SCOPE_REVIEW_REQUIRED_NO_CHANGES'; end if;
 perform 1 from public.tsnu_unit_assignments where unit='B1103' for update;
 if exists(select 1 from public.tsnu_unit_assignments where unit='B1103'
  and (lot<>'Lot 5 · Girona - Alt Maresme' or zone<>'Figueres' or warehouse_id<>'lot5_figueres_central'))
 or exists(select 1 from public.tsnu_shift_sessions where unit='B1103' and ended_at is null
  and (lot<>'Lot 5 · Girona - Alt Maresme' or zone<>'Figueres' or warehouse_id<>'lot5_figueres_central'))
 then raise exception 'B1103_ASSIGNMENT_REVIEW_REQUIRED_NO_CHANGES'; end if;
 update public.tsnu_units set active=true
 where lot='Lot 5 · Girona - Alt Maresme' and zone='Figueres' and unit='B1103';
 insert into public.tsnu_unit_assignments(lot,zone,unit,warehouse_id,checklist_version)
 values('Lot 5 · Girona - Alt Maresme','Figueres','B1103','lot5_figueres_central','tsnu-b1103-provisional-v1')
 on conflict(lot,unit) do nothing;
end $migration$;
commit;

select
 exists(select 1 from public.tsnu_units where lot='Lot 5 · Girona - Alt Maresme'
  and zone='Figueres' and unit='B1103' and active) as b1103_active,
 position('B1103_PROVISIONAL_V1' in pg_get_functiondef('public.submit_tsnu_checklist(uuid,jsonb)'::regprocedure))>0 as b1103_checklist_ready,
 exists(select 1 from public.tsnu_unit_assignments where lot='Lot 5 · Girona - Alt Maresme'
  and zone='Figueres' and unit='B1103' and warehouse_id='lot5_figueres_central') as b1103_figueres_consumption_ready,
 position('t.active' in pg_get_functiondef('public.get_admin_report_data(text,text,date,date)'::regprocedure))>0 as b1103_report_roster_ready;
