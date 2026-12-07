-- K1351, K1358, K1359 pasan de Girona a Blanes. Históricos intactos.
begin;
set local lock_timeout='3s';
set local statement_timeout='15s';
lock table public.tsnu_units,public.tsnu_unit_assignments,public.fleet_vehicle_registry,
 public.device_authorizations,public.tsnu_shift_sessions in share row exclusive mode;
do $$
declare l constant text:='Lot 5 · Girona - Alt Maresme';
 units constant text[]:=array['K1351','K1358','K1359'];
begin
 if not exists(select 1 from public.warehouses where id='lot5_blanes_central' and lot=l and zone='Blanes' and kind='central') then
 raise exception 'MAGATZEM_BLANES_NO_VERIFICAT'; end if;
 if exists(select 1 from unnest(units) u where not exists(select 1 from public.tsnu_units t where t.unit=u and t.lot=l and t.zone in ('Girona','Blanes')))
 or exists(select 1 from public.tsnu_units where unit=any(units) and active and (lot<>l or zone not in ('Girona','Blanes'))) then
 raise exception 'UNITATS_BLANES_ESTAT_NO_PREVIST'; end if;
 if exists(select 1 from public.tsnu_unit_assignments where unit=any(units) and
 (lot<>l or zone<>'Blanes' or warehouse_id<>'lot5_blanes_central' or checklist_version<>'tsnu-k-v3')) then
 raise exception 'ASSIGNACIO_EXISTENT_NO_SHA_TOCAT_RES'; end if;
 -- If newly activated after the read-only review, stop instead of disrupting work.
 if exists(select 1 from public.device_authorizations d where d.unit=any(units) and d.active and
 not exists(select 1 from public.tsnu_unit_assignments a where a.lot=d.lot and a.unit=d.unit and a.zone='Blanes' and a.warehouse_id='lot5_blanes_central'))
 or exists(select 1 from public.tsnu_shift_sessions where unit=any(units) and ended_at is null and
 (lot<>l or zone<>'Blanes' or warehouse_id<>'lot5_blanes_central')) then
 raise exception 'UNITAT_ACTIVA_O_GUARDIA_OBERTA_NO_SHA_TOCAT_RES'; end if;
 if exists(select 1 from (values('K1351','4698NLJ'),('K1358','3294NLL'),('K1359','3290NLL')) v(unit,plate)
 where not exists(select 1 from public.fleet_vehicle_registry f where f.lot=l and f.vehicle=v.unit and f.plate=v.plate and f.reference_zone in ('Girona','Blanes'))) then
 raise exception 'MATRICULES_BLANES_NO_VERIFICADES'; end if;
 insert into public.tsnu_units(lot,zone,unit,active) select l,'Blanes',u,true from unnest(units) u
 on conflict(lot,zone,unit) do update set active=true;
 update public.tsnu_units set active=false where lot=l and unit=any(units) and zone='Girona';
 insert into public.tsnu_unit_assignments(lot,zone,unit,warehouse_id,checklist_version)
 select l,'Blanes',u,'lot5_blanes_central','tsnu-k-v3' from unnest(units) u
 on conflict(lot,unit) do nothing;
 update public.fleet_vehicle_registry set reference_zone='Blanes' where lot=l and vehicle=any(units);
end $$;
commit;
select count(*)=3 as blanes_three_units_ready,
 bool_and(u.active and a.warehouse_id='lot5_blanes_central' and a.checklist_version='tsnu-k-v3') as blanes_warehouse_ready
from public.tsnu_units u join public.tsnu_unit_assignments a using(lot,zone,unit)
where u.lot='Lot 5 · Girona - Alt Maresme' and u.zone='Blanes' and u.unit in ('K1351','K1358','K1359');
