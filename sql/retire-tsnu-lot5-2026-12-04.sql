-- Baixa T1737, T1739 i T1742 NOMES al Lot 5.
-- Conserva les assignacions historiques, checklists, consums i auditories.
-- Tancament autoritzat de dues guardies antigues, conservant respostes i rebuts.
-- Qualsevol altra guardia oberta o canvi en la verificacio atura la baixa.
begin;
set local lock_timeout = '2s';
set local statement_timeout = '10s';

do $retire$
declare
 v_lot constant text := 'Lot 5 · Girona - Alt Maresme';
 v_units constant text[] := array['T1737','T1739','T1742'];
 v_unit text;
begin
 foreach v_unit in array v_units loop
  if not exists(select 1 from public.tsnu_units where lot=v_lot and unit=v_unit) then
   raise exception 'UNITAT_NO_TROBADA_AL_LOT5: %', v_unit;
  end if;
 end loop;

 -- Lock only the affected roster and permissions; never lock all units.
 perform 1 from public.tsnu_units where lot=v_lot and unit=any(v_units)
 order by unit,zone for update;
 perform 1 from public.device_authorizations where lot=v_lot and unit=any(v_units)
 order by user_id for update;

 -- Same device lock as the TSNU shift workflow; protect work already open.
 perform pg_advisory_xact_lock(hashtextextended(d.user_id::text,51))
 from public.device_authorizations d where d.lot=v_lot and d.unit=any(v_units)
 order by d.user_id;

 perform 1 from public.tsnu_shift_sessions
 where lot=v_lot and unit=any(v_units) and ended_at is null order by id for update;

 if exists(select 1 from public.tsnu_shift_sessions s
   where s.lot=v_lot and s.unit=any(v_units) and s.ended_at is null
   and not exists (
    select 1 from (values
     ('e5af768f-379d-43b7-a163-2d93d36c6dc0','T1737','a81d422a',
      '2026-09-22 04:07:39.8+00'::timestamptz,'2026-09-22 04:08:10.933155+00'::timestamptz,'TSNU-v1',23),
     ('0a49ad8c-6401-4ec6-a5cc-a556a0f2226e','T1739','e2b0143d',
      '2026-12-02 09:23:48.1+00'::timestamptz,'2026-12-02 09:31:01.254262+00'::timestamptz,'tsnu-t-v3',27)
    ) verified(id,unit,mobile,started,submitted,version,answers)
    join public.device_authorizations d on d.user_id=s.user_id
    where s.id::text=verified.id and s.unit=verified.unit
     and s.zone='Olot' and s.warehouse_id='lot5_olot_central'
     and s.started_at=verified.started and s.checklist_submitted_at=verified.submitted
     and s.checklist_version=verified.version
     and jsonb_typeof(s.checklist_answers)='object'
     and (select count(*) from jsonb_object_keys(case when jsonb_typeof(s.checklist_answers)='object'
       then s.checklist_answers else '{}'::jsonb end))=verified.answers
     and left(d.user_id::text,8)=verified.mobile and d.active=false
     and d.lot=v_lot and d.unit=s.unit
     and not exists(select 1 from public.tsnu_withdrawals w where w.shift_id=s.id)
   )) then
  raise exception 'GUARDIA_TSNU_OBERTA_NO_SHA_TOCAT_RES';
 end if;

 -- Same Madrid midnight boundary as the existing expired-TSNU-shift workflow.
 -- Recovery metadata records that this administrative closure happens today.
 update public.tsnu_shift_sessions s
 set ended_at=(((s.started_at at time zone 'Europe/Madrid')::date+1)::timestamp at time zone 'Europe/Madrid'),
     close_source='recovery',recovered_at=now(),
     recovery_reason='OWNER_APPROVED_UNIT_RETIREMENT_2026_12_04'
 where s.lot=v_lot and s.zone='Olot' and s.ended_at is null
 and ((s.unit='T1737' and s.id::text='e5af768f-379d-43b7-a163-2d93d36c6dc0')
   or (s.unit='T1739' and s.id::text='0a49ad8c-6401-4ec6-a5cc-a556a0f2226e'));

 update public.tsnu_units set active=false
 where lot=v_lot and unit=any(v_units) and active;
 update public.device_authorizations set active=false
 where lot=v_lot and unit=any(v_units) and active;
end $retire$;
commit;

select u.unit,u.zone,u.active,
 not exists(select 1 from public.tsnu_shift_sessions s
   where s.lot=u.lot and s.unit=u.unit and s.ended_at is null) as sense_guardia_oberta,
 not exists(select 1 from public.device_authorizations d
   where d.lot=u.lot and d.unit=u.unit and d.active) as sense_permis_actiu
from public.tsnu_units u
where u.lot='Lot 5 · Girona - Alt Maresme' and u.unit in ('T1737','T1739','T1742')
order by u.unit,u.zone;
