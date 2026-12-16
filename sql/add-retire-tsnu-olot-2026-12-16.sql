-- Alta de T1650 i T1652 a Olot i baixa operativa de T1743.
-- Conserva assignacions, guàrdies tancades, checklists, consums i auditories històriques.
-- Les unitats noves queden al padró TSNU d'Olot; el magatzem es manté per al flux
-- d'assignació explícita existent (igual que T1651).
begin;
set local lock_timeout = '2s';
set local statement_timeout = '10s';

do $migration$
declare
  v_lot constant text := 'Lot 5 · Girona - Alt Maresme';
  v_new constant text[] := array['T1650','T1652'];
begin
  -- No moguis silenciosament una unitat que ja estigui activa o assignada a una
  -- altra zona del mateix lot.
  if exists (
    select 1 from public.tsnu_units
    where lot=v_lot and unit=any(v_new) and active and zone<>'Olot'
  ) or exists (
    select 1 from public.tsnu_unit_assignments
    where lot=v_lot and unit=any(v_new) and zone<>'Olot'
  ) then
    raise exception 'T1650_T1652_ASSIGNADES_A_UNA_ALTRA_ZONA';
  end if;

  -- La baixa només afecta T1743 d'Olot i no pot tallar una guàrdia oberta.
  if not exists (
    select 1 from public.tsnu_units
    where lot=v_lot and zone='Olot' and unit='T1743'
  ) then
    raise exception 'T1743_OLOT_NO_TROBADA';
  end if;
  if exists (
    select 1 from public.tsnu_units
    where lot=v_lot and unit='T1743' and active and zone<>'Olot'
  ) or exists (
    select 1 from public.tsnu_unit_assignments
    where lot=v_lot and unit='T1743' and zone<>'Olot'
  ) then
    raise exception 'T1743_ASSIGNADA_A_UNA_ALTRA_ZONA';
  end if;
  if exists (
    select 1 from public.tsnu_shift_sessions
    where lot=v_lot and unit='T1743' and ended_at is null
  ) then
    raise exception 'T1743_GUARDIA_OBERTA_NO_SHA_TOCAT_RES';
  end if;

  perform 1 from public.tsnu_units
   where lot=v_lot and (unit=any(v_new) or unit='T1743')
   order by unit,zone for update;
  perform 1 from public.device_authorizations
   where lot=v_lot and unit='T1743'
   order by user_id for update;

  insert into public.tsnu_units(lot,zone,unit,active)
  select v_lot,'Olot',u,true from unnest(v_new) as x(u)
  on conflict(lot,zone,unit) do update
    set active=true;

  -- No s'esborra cap assignació ni cap registre històric.
  update public.tsnu_units
     set active=false
   where lot=v_lot and zone='Olot' and unit='T1743';

  -- La taula d'autoritzacions no porta zona: es limita a la unitat amb assignació
  -- històrica a Olot i només desactiva permisos actius.
  update public.device_authorizations d
     set active=false
   where d.lot=v_lot and d.unit='T1743' and d.active
     and exists (
       select 1 from public.tsnu_unit_assignments a
       where a.lot=d.lot and a.unit=d.unit and a.zone='Olot'
     );
end $migration$;
commit;

-- Verificació posterior: les altes són actives a Olot i T1743 queda inactiva;
-- no es retorna ni esborra cap històric.
select unit,zone,active
  from public.tsnu_units
 where lot='Lot 5 · Girona - Alt Maresme'
   and ((zone='Olot' and unit in ('T1650','T1652','T1743')))
 order by unit;

select unit,
       count(*) filter (where active) as permisos_actius
  from public.device_authorizations
 where lot='Lot 5 · Girona - Alt Maresme'
   and unit='T1743'
 group by unit;
