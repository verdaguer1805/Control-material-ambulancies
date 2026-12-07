-- Ejecutar solo con Run del propietario. Cinco pruebas cerradas, por ID exacto.
-- Conserva G450, G452 y G415. No toca permisos, almacenes, consumos ni checklists.
-- Copia privada recuperable antes de retirar las pruebas del registro operativo.
begin;
set local lock_timeout='3s';
set local statement_timeout='15s';
lock table public.unit_operability_incidents in share row exclusive mode;
create table if not exists app_private.operability_test_archive_20261207 (
 source_id uuid primary key,
 before_record jsonb not null,
 archived_at timestamptz not null default clock_timestamp(),
 database_actor text not null default current_user,
 justification text not null
);
revoke all on app_private.operability_test_archive_20261207 from public,anon,authenticated;

create temporary table operability_cleanup_targets_20261207(id uuid primary key,unit text,fingerprint text) on commit drop;
insert into operability_cleanup_targets_20261207 values
 ('a99cf4e2-5c43-439a-b9b7-b36c8a8ae4c8','G216','6f41e95caef71d73d29c507281d16c29'),
 ('0c6f9bb2-d32c-441b-9867-fd35ca0ae527','G216','b0a5ddf5dec988f2a0715ee9a787296f'),
 ('599e9e0e-e361-4e69-b606-4d5f93bddaea','SL50','3c2db27f677d4aad1f12852e69a87859'),
 ('354926d8-d489-4650-85e5-09e85be3edde','SL50','9731fce0b724c4fdd827ee54ef06af2c'),
 ('aaa3b824-a0ab-4123-bfb6-96d3ef85e1b0','SL50','a79d7fa879c68372ef66a2833c377a00');

do $$
declare target record; current_record jsonb; archived_record jsonb; others_before jsonb; others_after jsonb;
begin
 if not exists(select 1 from public.unit_operability_incidents i
  where i.id='831897a1-1ad2-42a4-bb32-798f6b2208eb' and i.unit='G415'
  and md5(to_jsonb(i)::text)='4e243174441b3ad32e1257dff296903a')
 then raise exception 'G415_CHANGED_REVIEW_REQUIRED_NO_CHANGES';end if;
 select coalesce(jsonb_agg(to_jsonb(i) order by i.id),'[]'::jsonb) into others_before
 from public.unit_operability_incidents i where not exists(select 1 from operability_cleanup_targets_20261207 t where t.id=i.id);
 for target in select * from operability_cleanup_targets_20261207 loop
  select to_jsonb(i) into current_record from public.unit_operability_incidents i where i.id=target.id;
  select before_record into archived_record from app_private.operability_test_archive_20261207 where source_id=target.id;
  if current_record is null then
   if archived_record is null or md5(archived_record::text)<>target.fingerprint then
    raise exception 'TEST_MISSING_WITHOUT_MATCHING_ARCHIVE_NO_CHANGES';
   end if;
  else
   if current_record->>'lot'<>'Lot 5 · Girona - Alt Maresme'
    or current_record->>'unit'<>target.unit or current_record->>'ended_at' is null
    or md5(current_record::text)<>target.fingerprint then
    raise exception 'TEST_CHANGED_REVIEW_REQUIRED_NO_CHANGES';
   end if;
   if archived_record is not null and archived_record<>current_record then
    raise exception 'ARCHIVE_MISMATCH_NO_CHANGES';
   end if;
   insert into app_private.operability_test_archive_20261207(source_id,before_record,justification)
    values(target.id,current_record,'Owner identified three SL50 and two G216 records as tests; explicitly preserve G415.')
    on conflict(source_id) do nothing;
   delete from public.unit_operability_incidents i where i.id=target.id
    and exists(select 1 from app_private.operability_test_archive_20261207 a where a.source_id=i.id and a.before_record=to_jsonb(i));
  end if;
 end loop;
 if exists(select 1 from public.unit_operability_incidents i join operability_cleanup_targets_20261207 t on t.id=i.id)
 then raise exception 'TEST_REMOVAL_INCOMPLETE_NO_CHANGES';end if;
 select coalesce(jsonb_agg(to_jsonb(i) order by i.id),'[]'::jsonb) into others_after from public.unit_operability_incidents i;
 if others_before is distinct from others_after then raise exception 'OTHER_RECORDS_CHANGED_NO_CHANGES';end if;
end $$;

select
 (select count(*)=5 from app_private.operability_test_archive_20261207 a join operability_cleanup_targets_20261207 t on t.id=a.source_id and md5(a.before_record::text)=t.fingerprint) as five_tests_archived,
 not exists(select 1 from public.unit_operability_incidents i join operability_cleanup_targets_20261207 t on t.id=i.id) as five_tests_removed,
 exists(select 1 from public.unit_operability_incidents i where id='831897a1-1ad2-42a4-bb32-798f6b2208eb' and md5(to_jsonb(i)::text)='4e243174441b3ad32e1257dff296903a') as g415_preserved,
 (select count(*) from public.unit_operability_incidents where lot='Lot 5 · Girona - Alt Maresme') as lot5_records_remaining,
 (select jsonb_agg(unit order by unit) from public.unit_operability_incidents where lot='Lot 5 · Girona - Alt Maresme') as remaining_units;
commit;
