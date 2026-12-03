-- Lot 5: catalogue corrections only. Run before publishing the selectors.
-- Does not change mobile permissions, assignments, shifts, answers or stock.
-- Existing rows are retained for historical foreign keys.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '15s';
lock table public.tsnu_units, public.tsnu_unit_assignments,
 public.fleet_vehicle_registry in share row exclusive mode;

create temporary table tsnu_zone_change_20261203(
 unit text primary key, old_zone text, new_zone text, plate text
) on commit drop;
insert into tsnu_zone_change_20261203 values
 ('KE1401','Figueres','Girona','1215NLP'),
 ('KE1402','Figueres','Girona','1216NLP'),
 ('KE1399','Blanes','Figueres','1214NLP'),
 ('KE1400','Blanes','Figueres','1210NLP');

do $$
declare v_lot constant text := 'Lot 5 · Girona - Alt Maresme';
begin
 -- Reserve B1103 without enabling a checklist before its photos/materials exist.
 if exists(select 1 from public.tsnu_units where upper(btrim(unit))='B1103'
   and (lot<>v_lot or zone<>'Figueres' or active or unit<>'B1103'))
 or exists(select 1 from public.tsnu_unit_assignments where upper(btrim(unit))='B1103')
 or exists(select 1 from public.tsnu_shift_sessions where upper(btrim(unit))='B1103') then
   raise exception 'B1103_JA_CONFIGURADA: revisar abans de deixar el checklist pendent';
 end if;
 -- K1375 was absent from the live TSNU catalogue. Refuse a newly found location.
 if exists(select 1 from public.tsnu_units
   where upper(btrim(unit))='K1375' and (lot<>v_lot or zone<>'Figueres' or unit<>'K1375'))
 or exists(select 1 from public.tsnu_unit_assignments
   where upper(btrim(unit))='K1375' and (lot<>v_lot or zone<>'Figueres'))
 or exists(select 1 from public.fleet_vehicle_registry
   where vehicle='K1375' and (lot<>v_lot or reference_zone<>'Figueres')) then
   raise exception 'K1375_JA_EXISTEIX_EN_UNA_ALTRA_ZONA: no s ha modificat res';
 end if;
 if exists(select 1 from tsnu_zone_change_20261203 c
   where not exists(select 1 from public.tsnu_units u
    where u.lot=v_lot and u.unit=c.unit and u.zone in(c.old_zone,c.new_zone)))
 or exists(select 1 from public.tsnu_units u join tsnu_zone_change_20261203 c using(unit)
   where u.lot=v_lot and u.active and u.zone not in(c.old_zone,c.new_zone)) then
   raise exception 'CATALOG_TSNU_DIFERENT_DEL_PREVIST: revisar abans de continuar';
 end if;
 -- Never guess a replacement warehouse for an already configured mobile.
 if exists(select 1 from public.tsnu_unit_assignments a join tsnu_zone_change_20261203 c using(unit)
   where a.lot=v_lot and a.zone<>c.new_zone) then
   raise exception 'ASSIGNACIO_MAGATZEM_EXISTENT: revisar el magatzem abans de moure la unitat';
 end if;
 if exists(select 1 from public.tsnu_shift_sessions s join tsnu_zone_change_20261203 c using(unit)
   where s.lot=v_lot and s.ended_at is null and s.zone<>c.new_zone) then
   raise exception 'GUARDIA_TSNU_OBERTA: no s ha modificat res';
 end if;
 if exists(select 1 from tsnu_zone_change_20261203 c
   where not exists(select 1 from public.fleet_vehicle_registry f
    where f.lot=v_lot and f.vehicle=c.unit and f.plate=c.plate
     and f.reference_zone in(c.old_zone,c.new_zone))) then
   raise exception 'MATRICULA_O_ZONA_DIFERENT_DEL_PREVIST: no s ha modificat res';
 end if;
end $$;

insert into public.tsnu_units(lot,zone,unit,active)
select 'Lot 5 · Girona - Alt Maresme',new_zone,unit,true from tsnu_zone_change_20261203
on conflict(lot,zone,unit) do update set active=true;
update public.tsnu_units u set active=false
from tsnu_zone_change_20261203 c
where u.lot='Lot 5 · Girona - Alt Maresme' and u.unit=c.unit and u.zone=c.old_zone;
update public.fleet_vehicle_registry f set reference_zone=c.new_zone
from tsnu_zone_change_20261203 c
where f.lot='Lot 5 · Girona - Alt Maresme' and f.vehicle=c.unit;
-- No plate invented for K1375. Warehouse chosen explicitly when configuring it.
insert into public.tsnu_units(lot,zone,unit,active)
values('Lot 5 · Girona - Alt Maresme','Figueres','K1375',true)
on conflict(lot,zone,unit) do update set active=true;
-- Inactive = visible as pending in the new app, not available for operational assignment.
insert into public.tsnu_units(lot,zone,unit,active)
values('Lot 5 · Girona - Alt Maresme','Figueres','B1103',false)
on conflict(lot,zone,unit) do nothing;
commit;

select unit,zone,active from public.tsnu_units
where lot='Lot 5 · Girona - Alt Maresme'
 and unit in('B1103','K1375','KE1399','KE1400','KE1401','KE1402')
order by unit,active desc,zone;
