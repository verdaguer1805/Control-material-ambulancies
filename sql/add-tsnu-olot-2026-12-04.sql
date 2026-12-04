-- Alta T1647, T1648 i T1649: Lot 5, Olot, magatzem central.
-- No assigna mobils, no inventa matricules i no modifica historics ni estoc.
begin;
set local lock_timeout='2s';
set local statement_timeout='10s';
do $add_units$
declare
 v_lot constant text := 'Lot 5 · Girona - Alt Maresme';
 v_units constant text[] := array['T1647','T1648','T1649'];
begin
 if not exists(select 1 from public.warehouses where id='lot5_olot_central'
  and lot=v_lot and zone='Olot' and kind='central') then
  raise exception 'MAGATZEM_CENTRAL_OLOT_NO_VERIFICAT';
 end if;
 perform 1 from public.tsnu_units where lot=v_lot and unit=any(v_units) order by unit,zone for update;
 perform 1 from public.tsnu_unit_assignments where lot=v_lot and unit=any(v_units) order by unit for update;
 if exists(select 1 from public.tsnu_units where lot=v_lot and unit=any(v_units) and active and zone<>'Olot')
 or exists(select 1 from public.tsnu_unit_assignments where lot=v_lot and unit=any(v_units)
  and (zone<>'Olot' or warehouse_id<>'lot5_olot_central'))
 or exists(select 1 from public.tsnu_shift_sessions where lot=v_lot and unit=any(v_units) and ended_at is null
  and (zone<>'Olot' or warehouse_id<>'lot5_olot_central')) then
  raise exception 'ASSIGNACIO_EXISTENT_DIFERENT_NO_SHA_TOCAT_RES';
 end if;
 insert into public.tsnu_units(lot,zone,unit,active)
 select v_lot,'Olot',u,true from unnest(v_units) u
 on conflict(lot,zone,unit) do update set active=true where not tsnu_units.active;
 insert into public.tsnu_unit_assignments(lot,zone,unit,warehouse_id,checklist_version)
 select v_lot,'Olot',u,'lot5_olot_central','tsnu-t-v3' from unnest(v_units) u
 on conflict(lot,unit) do nothing;
end $add_units$;
commit;
select u.unit,u.zone,u.active,a.warehouse_id
from public.tsnu_units u join public.tsnu_unit_assignments a on a.lot=u.lot and a.unit=u.unit and a.zone=u.zone
where u.lot='Lot 5 · Girona - Alt Maresme' and u.zone='Olot' and u.unit in ('T1647','T1648','T1649') order by u.unit;
