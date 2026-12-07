-- Nou unitats TSNU passen a Girona (Lot 5).
-- Conserva les files antigues, guàrdies, checklists, consums i incidències.
-- No assigna mòbils ni magatzems. Atura tot el canvi si hi ha feina en curs.
begin;
set local lock_timeout='3s';
set local statement_timeout='15s';
lock table public.tsnu_units, public.tsnu_unit_assignments,
 public.fleet_vehicle_registry, public.device_authorizations,
 public.tsnu_shift_sessions in share row exclusive mode;

create temporary table girona_nine_change(
 unit text primary key, old_zone text not null, plate text not null
) on commit drop;
insert into girona_nine_change values
 ('KE1389','Blanes','1217NLP'),
 ('KE1392','Blanes','1577NLP'),
 ('KE1393','Blanes','1583NLP'),
 ('KE1394','Blanes','1261NLP'),
 ('KE1396','Blanes','1212NLP'),
 ('T1709','Blanes','9684NLH'),
 ('T1711','Blanes','9685NLH'),
 ('T1712','Blanes','9687NLH'),
 ('T1730','Figueres','9735NLH');

do $$
declare l constant text:='Lot 5 · Girona - Alt Maresme';
begin
 if exists(select 1 from girona_nine_change c where not exists(
   select 1 from public.tsnu_units u where u.lot=l and u.unit=c.unit
    and u.active and u.zone in(c.old_zone,'Girona')))
 or exists(select 1 from public.tsnu_units u join girona_nine_change c using(unit)
   where u.active and (u.lot<>l or u.zone not in(c.old_zone,'Girona'))) then
  raise exception 'CATALOG_CANVIAT_NO_SHA_TOCAT_RES';
 end if;
 if exists(select 1 from public.device_authorizations d join girona_nine_change c using(unit)
   where d.active) then
  raise exception 'MOBIL_ACTIU_NO_SHA_TOCAT_RES';
 end if;
 if exists(select 1 from public.tsnu_shift_sessions s join girona_nine_change c using(unit)
   where s.ended_at is null) then
  raise exception 'GUARDIA_OBERTA_NO_SHA_TOCAT_RES';
 end if;
 if exists(select 1 from public.tsnu_unit_assignments a join girona_nine_change c using(unit)
   where a.lot<>l or a.zone<>'Girona') then
  raise exception 'ASSIGNACIO_EXISTENT_NO_SHA_TOCAT_RES';
 end if;
 if exists(select 1 from girona_nine_change c where not exists(
   select 1 from public.fleet_vehicle_registry f where f.lot=l and f.vehicle=c.unit
    and f.plate=c.plate and f.reference_zone in(c.old_zone,'Girona'))) then
  raise exception 'MATRICULA_O_ZONA_CANVIADA_NO_SHA_TOCAT_RES';
 end if;
end $$;

insert into public.tsnu_units(lot,zone,unit,active)
select 'Lot 5 · Girona - Alt Maresme','Girona',unit,true from girona_nine_change
on conflict(lot,zone,unit) do update set active=true;

update public.tsnu_units u set active=false
from girona_nine_change c
where u.lot='Lot 5 · Girona - Alt Maresme' and u.unit=c.unit and u.zone=c.old_zone;

update public.fleet_vehicle_registry f set reference_zone='Girona'
from girona_nine_change c
where f.lot='Lot 5 · Girona - Alt Maresme' and f.vehicle=c.unit;

do $$
begin
 if (select count(*) from public.tsnu_units u join girona_nine_change c using(unit)
   where u.lot='Lot 5 · Girona - Alt Maresme' and u.zone='Girona' and u.active)<>9
 or (select count(*) from public.tsnu_units u join girona_nine_change c using(unit)
   where u.lot='Lot 5 · Girona - Alt Maresme' and u.zone=c.old_zone and not u.active)<>9 then
  raise exception 'VERIFICACIO_FINAL_FALLIDA_NO_SHA_TOCAT_RES';
 end if;
end $$;
commit;

select unit,zone,active from public.tsnu_units
where lot='Lot 5 · Girona - Alt Maresme'
 and unit in('KE1389','KE1392','KE1393','KE1394','KE1396','T1709','T1711','T1712','T1730')
order by unit,active desc,zone;
