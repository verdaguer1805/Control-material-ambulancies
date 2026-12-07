-- B1103 v2: admite la numeración revisada y conserva íntegra la ruta v1.
-- No modifica sesiones existentes, asignaciones, permisos ni existencias.
begin;
set local lock_timeout='3s';
set local statement_timeout='15s';
do $migration$
declare d text;anchor constant text:=' -- B1103_PROVISIONAL_V1: after ownership, replay and open-shift checks.';
 branch constant text:=$branch$
 -- B1103_PHOTO_V2: explicit versioned keys; old answers still use the unchanged v1 branch.
 if v_shift.unit='B1103' and exists(select 1 from jsonb_object_keys(p_answers) k where k like 'B1103 v2 · %') then
  select array_agg(value) into v_required from jsonb_array_elements_text(
   '["B1103 v2 · Puerta corredera exterior · Punto 1 · Pendiente · 1 unidad","B1103 v2 · Puerta corredera exterior · Punto 2 · Botellas de oxígeno de 5 l · 2 unidades","B1103 v2 · Puerta corredera exterior · Punto 2 · Botellas de oxígeno de 10 l · 2 unidades","B1103 v2 · Zona posterior · Punto 1 · Tablero espinal · 1 unidad","B1103 v2 · Zona posterior · Punto 2 · Rampa de asistencia","B1103 v2 · Lateral derecho · Silla · Punto 1 · Silla + cargador · 1 unidad","B1103 v2 · Lateral derecho · Armario · Punto 1 · Pendiente · 1 unidad","B1103 v2 · Lateral derecho · Armario · Punto 2 · Pendiente · 1 unidad","B1103 v2 · Lateral derecho · Armario · Punto 3 · Pendiente · 1 unidad","B1103 v2 · Lateral derecho · Armario · Punto 4 · Pendiente · 1 unidad","B1103 v2 · Lateral derecho · Armario · Punto 5 · Pendiente · 1 unidad","B1103 v2 · Lateral derecho · Armario · Punto 6 · Pendiente · 1 unidad","B1103 v2 · Lateral derecho · Armario · Punto 7 · Pendiente · 1 unidad","B1103 v2 · Lateral derecho · Armario · Punto 8 · Pendiente · 1 unidad","B1103 v2 · Lateral izquierdo interior · Punto 1 · Pendiente · 1 unidad","B1103 v2 · Lateral izquierdo interior · Punto 2 · Pendiente · 1 unidad","B1103 v2 · Lateral izquierdo interior · Punto 3 · Pendiente · 1 unidad","B1103 v2 · Lateral izquierdo interior · Punto 4 · Pendiente · 1 unidad","B1103 v2 · Lateral izquierdo interior · Punto 5 · Pendiente · 1 unidad","B1103 v2 · Lateral izquierdo interior · Punto 6 · Pendiente · 1 unidad","B1103 v2 · Lateral izquierdo interior · Punto 7 · Pendiente · 1 unidad","B1103 v2 · Lateral izquierdo interior · Punto 8 · Pendiente · 1 unidad","B1103 v2 · Lateral izquierdo interior · Punto 9 · Pendiente · 1 unidad","B1103 v2 · Lateral izquierdo interior · Punto 10 · Pendiente · 1 unidad","B1103 v2 · Lateral izquierdo interior · Punto 11 · Pendiente · 1 unidad","B1103 v2 · Lateral izquierdo interior · Punto 12 · Pendiente · 1 unidad"]'::jsonb -- B1103_V2_KEYS
  );
  if exists(select 1 from unnest(v_required) x where coalesce(p_answers->>x,'') not in ('ok','issue'))
   or exists(select 1 from jsonb_object_keys(p_answers) x where not (x=any(v_required)))
  then raise exception 'INCOMPLETE_CHECKLIST';end if;
  update public.tsnu_shift_sessions set checklist_answers=p_answers,
   checklist_submitted_at=coalesce(checklist_submitted_at,now()),checklist_version='tsnu-b1103-provisional-v2'
  where id=p_shift_id returning * into v_shift;
  return to_jsonb(v_shift);
 end if;
 $branch$;
begin
 d:=pg_get_functiondef('public.submit_tsnu_checklist(uuid,jsonb)'::regprocedure);
 if position('B1103_PHOTO_V2' in d)=0 then
  if position('v_shift.user_id is distinct from auth.uid()' in d)=0
   or position('auth.uid() is null' in d)=0
   or position('CHECKLIST_ALREADY_SUBMITTED' in d)=0
   or position('if v_shift.ended_at is not null then raise exception ''INVALID_OPEN_SHIFT''; end if;' in d)=0
   or position('v_required text[]' in d)=0
   or array_length(string_to_array(d,anchor),1)<>2
   or position(anchor in d)<position('if v_shift.ended_at is not null' in d)
  then raise exception 'B1103_V2_DEFINITION_REVIEW_REQUIRED_NO_CHANGES';end if;
  execute replace(d,anchor,branch||anchor);
 end if;
end $migration$;
select position('B1103_PHOTO_V2' in pg_get_functiondef('public.submit_tsnu_checklist(uuid,jsonb)'::regprocedure))>0 as b1103_v2_ready,
 position('B1103_PROVISIONAL_V1' in pg_get_functiondef('public.submit_tsnu_checklist(uuid,jsonb)'::regprocedure))>0 as b1103_started_v1_preserved;
commit;
