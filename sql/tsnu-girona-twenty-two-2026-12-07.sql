-- Vint-i-dues unitats TSNU passen a Girona (Lot 5).
-- Conserva les files antigues, guàrdies, checklists, consums i incidències.
-- No assigna mòbils ni magatzems. Atura tot el canvi si hi ha feina en curs.
begin;
set local lock_timeout='3s';
set local statement_timeout='15s';
lock table public.tsnu_units, public.tsnu_unit_assignments,
 public.fleet_vehicle_registry, public.device_authorizations,
 public.tsnu_shift_sessions in share row exclusive mode;

create temporary table girona_twenty_two_change(
 unit text primary key, old_zone text not null, plate text not null
) on commit drop;
insert into girona_twenty_two_change values
 ('K1360','Blanes','3355NLL'),
 ('K1361','Blanes','3278NLL'),
 ('K1362','Blanes','9116NLL'),
 ('K1363','Blanes','9117NLL'),
 ('K1364','Blanes','9121NLL'),
 ('K1365','Blanes','9111NLL'),
 ('K1366','Blanes','9118NLL'),
 ('KE1395','Blanes','1585NLP'),
 ('KE1397','Blanes','1582NLP'),
 ('KE1398','Blanes','1724NLP'),
 ('T1701','Blanes','4290NLH'),
 ('T1702','Blanes','4291NLH'),
 ('T1703','Blanes','4292NLH'),
 ('T1704','Blanes','4298NLH'),
 ('T1705','Blanes','4296NLH'),
 ('T1706','Blanes','9733NLH'),
 ('T1707','Blanes','9683NLH'),
 ('T1708','Blanes','9732NLH'),
 ('T1710','Blanes','9741NLH'),
 ('T1713','Blanes','9686NLH'),
 ('T1714','Blanes','9689NLH'),
 ('T1715','Blanes','9688NLH');

do $$
declare l constant text:='Lot 5 · Girona - Alt Maresme';
begin
 if exists(select 1 from girona_twenty_two_change c where not exists(
   select 1 from public.tsnu_units u where u.lot=l and u.unit=c.unit
    and u.active and u.zone in(c.old_zone,'Girona')))
 or exists(select 1 from public.tsnu_units u join girona_twenty_two_change c using(unit)
   where u.active and (u.lot<>l or u.zone not in(c.old_zone,'Girona'))) then
  raise exception 'CATALOG_CANVIAT_NO_SHA_TOCAT_RES';
 end if;
 if exists(select 1 from public.device_authorizations d join girona_twenty_two_change c using(unit)
   where d.active) then
  raise exception 'MOBIL_ACTIU_NO_SHA_TOCAT_RES';
 end if;
 if exists(select 1 from public.tsnu_shift_sessions s join girona_twenty_two_change c using(unit)
   where s.ended_at is null) then
  raise exception 'GUARDIA_OBERTA_NO_SHA_TOCAT_RES';
 end if;
 if exists(select 1 from public.tsnu_unit_assignments a join girona_twenty_two_change c using(unit)
   where a.lot<>l or a.zone<>'Girona') then
  raise exception 'ASSIGNACIO_EXISTENT_NO_SHA_TOCAT_RES';
 end if;
 if exists(select 1 from girona_twenty_two_change c where not exists(
   select 1 from public.fleet_vehicle_registry f where f.lot=l and f.vehicle=c.unit
    and f.plate=c.plate and f.reference_zone in(c.old_zone,'Girona'))) then
  raise exception 'MATRICULA_O_ZONA_CANVIADA_NO_SHA_TOCAT_RES';
 end if;
end $$;

insert into public.tsnu_units(lot,zone,unit,active)
select 'Lot 5 · Girona - Alt Maresme','Girona',unit,true from girona_twenty_two_change
on conflict(lot,zone,unit) do update set active=true;

update public.tsnu_units u set active=false
from girona_twenty_two_change c
where u.lot='Lot 5 · Girona - Alt Maresme' and u.unit=c.unit and u.zone=c.old_zone;

update public.fleet_vehicle_registry f set reference_zone='Girona'
from girona_twenty_two_change c
where f.lot='Lot 5 · Girona - Alt Maresme' and f.vehicle=c.unit;

do $$
begin
 if (select count(*) from public.tsnu_units u join girona_twenty_two_change c using(unit)
   where u.lot='Lot 5 · Girona - Alt Maresme' and u.zone='Girona' and u.active)<>22
 or (select count(*) from public.tsnu_units u join girona_twenty_two_change c using(unit)
   where u.lot='Lot 5 · Girona - Alt Maresme' and u.zone=c.old_zone and not u.active)<>22 then
  raise exception 'VERIFICACIO_FINAL_FALLIDA_NO_SHA_TOCAT_RES';
 end if;
end $$;
commit;

select unit,zone,active from public.tsnu_units
where lot='Lot 5 · Girona - Alt Maresme'
 and unit in('K1360','K1361','K1362','K1363','K1364','K1365','K1366','KE1395','KE1397','KE1398','T1701','T1702','T1703','T1704','T1705','T1706','T1707','T1708','T1710','T1713','T1714','T1715')
order by unit,active desc,zone;
