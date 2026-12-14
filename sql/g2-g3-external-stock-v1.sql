-- G2/G3 external-stock migration for Lot 5.
-- G2/G3 units remain available for checklists and inoperativities, but never
-- consume Falck stock. The migration is transactional and fails closed.
begin;

create table if not exists public.non_stock_units (
  lot text not null,
  unit text not null,
  reason text not null default 'external_supply',
  active boolean not null default true,
  updated_at timestamptz not null default clock_timestamp(),
  primary key (lot, unit)
);
alter table public.non_stock_units enable row level security;
revoke all on public.non_stock_units from public, anon, authenticated;

do $$
begin
  if to_regclass('public.expansion_warehouse_weights') is null
     or to_regclass('public.expansion_material_baselines') is null
     or to_regclass('public.unit_warehouse_assignments') is null
     or to_regprocedure('public.recalculate_expansion_central(text,text)') is null
     or to_regprocedure('public.require_single_consumption_device(text,text)') is null then
    raise exception 'G2G3_EXTERNAL_STOCK_SCHEMA_NOT_READY';
  end if;
  if not exists(
    select 1 from public.warehouses w
    join public.expansion_warehouse_weights x on x.warehouse_id=w.id
    where w.lot='Lot 5 · Girona - Alt Maresme'
      and w.zone in ('Figueres','Girona','Blanes')
  ) then raise exception 'G2G3_EXTERNAL_STOCK_WEIGHTS_NOT_READY'; end if;
  if exists(
    select 1
    from public.warehouse_inventory i
    join public.warehouses w on w.id=i.warehouse_id
    join public.expansion_warehouse_weights x on x.warehouse_id=w.id
    left join public.expansion_material_baselines b on b.material=i.material
    where w.lot='Lot 5 · Girona - Alt Maresme'
      and w.zone in ('Figueres','Girona','Blanes')
      and b.material is null
  ) then raise exception 'G2G3_EXTERNAL_STOCK_BASELINE_MISSING'; end if;
  if exists(
    select 1
    from public.warehouses w
    join public.expansion_warehouse_weights x on x.warehouse_id=w.id
    where w.lot='Lot 5 · Girona - Alt Maresme'
      and w.zone in ('Figueres','Girona','Blanes')
      and w.kind='subwarehouse'
      and not exists(select 1 from public.warehouse_inventory i where i.warehouse_id=w.id)
  ) then raise exception 'G2G3_EXTERNAL_STOCK_INVENTORY_NOT_READY'; end if;
end $$;

-- Keep a named audit row for every currently assigned G2/G3 unit. Future
-- G2/G3 units are also protected by the prefix check in the RPC patch below.
insert into public.non_stock_units(lot, unit, reason, active)
select distinct w.lot, a.unit, 'external_supply', true
from public.unit_warehouse_assignments a
join public.warehouses w on w.id=a.warehouse_id
where upper(trim(a.unit)) ~ '^G[23]'
on conflict (lot, unit) do update
set reason=excluded.reason, active=true, updated_at=clock_timestamp();

-- Recalculate stock weights from assignments while excluding supervisors and
-- every G2/G3 unit. Technical assignments are not deleted.
update public.expansion_warehouse_weights x
set unit_count=(
  select count(*)::integer
  from public.unit_warehouse_assignments a
  where a.warehouse_id=x.warehouse_id
    and upper(trim(a.unit)) !~ '^G[23]'
    and upper(trim(a.unit)) not like 'MATERIAL SUPERVISOR ·%'
)
from public.warehouses w
where w.id=x.warehouse_id
  and w.lot='Lot 5 · Girona - Alt Maresme'
  and w.zone in ('Figueres','Girona','Blanes');

-- Subwarehouse minimums are the approved per-unit baseline times the new
-- stock weight. Quantities and movement history are intentionally untouched.
update public.warehouse_inventory i
set minimum_base_quantity=b.minimum_quantity*x.unit_count,
    minimum_quantity=b.minimum_quantity*x.unit_count,
    updated_at=clock_timestamp()
from public.warehouses w
join public.expansion_warehouse_weights x on x.warehouse_id=w.id
cross join public.expansion_material_baselines b
where i.warehouse_id=w.id
  and b.material=i.material
  and w.lot='Lot 5 · Girona - Alt Maresme'
  and w.zone in ('Figueres','Girona','Blanes')
  and w.kind='subwarehouse';

-- Rebuild the three central safety totals from the corrected subwarehouse
-- minimums. This function is scoped by lot/zone and keeps safety percentages.
do $$
declare v_warehouse_id text; v_material text;
begin
  for v_warehouse_id in
    select w.id
    from public.warehouses w
    join public.expansion_warehouse_weights x on x.warehouse_id=w.id
    where w.lot='Lot 5 · Girona - Alt Maresme'
      and w.zone in ('Figueres','Girona','Blanes')
      and w.kind='subwarehouse'
    order by w.id
  loop
    for v_material in
      select material from public.warehouse_inventory
      where warehouse_id=v_warehouse_id order by material
    loop
      perform public.recalculate_expansion_central(v_warehouse_id,v_material);
    end loop;
  end loop;
end $$;

-- Patch only the consumption gate. Checklist and operability RPCs continue to
-- use their technical unit scope and are not changed by this migration.
do $$
declare definition text; changed text;
begin
  definition:=pg_get_functiondef('public.require_single_consumption_device(text,text)'::regprocedure);
  if definition is null or position('UNIT_WAREHOUSE_NOT_CONFIGURED' in definition)=0 then
    raise exception 'G2G3_EXTERNAL_STOCK_DEFINITION_REVIEW_REQUIRED';
  end if;
  -- An earlier G216-only patch may already be present. Only skip when the
  -- broader G2/G3 guard is already installed; otherwise add the guard once.
  if position('^G[23]' in definition)>0 then
    return;
  end if;
  changed:=regexp_replace(
    definition,
    E'\\yBEGIN\\y',
    $g2g3_guard$begin
 if exists(select 1 from public.non_stock_units r where r.lot=p_lot and r.unit=p_unit and r.active)
    or upper(trim(coalesce(p_unit,''))) ~ '^G[23]'
 then raise exception 'UNIT_EXTERNAL_STOCK'; end if;$g2g3_guard$,
    1, 1, 'i'
  );
  if changed=definition then raise exception 'G2G3_EXTERNAL_STOCK_PATCH_NOT_APPLIED'; end if;
  execute changed;
end $$;

select w.zone,w.name,w.id,x.unit_count,
       count(i.material)::integer as materials_configured,
       coalesce(sum(i.quantity),0)::integer as stock_quantity_unchanged
from public.warehouses w
join public.expansion_warehouse_weights x on x.warehouse_id=w.id
left join public.warehouse_inventory i on i.warehouse_id=w.id
where w.lot='Lot 5 · Girona - Alt Maresme'
  and w.zone in ('Figueres','Girona','Blanes')
group by w.zone,w.name,w.id,x.unit_count
order by w.zone,w.name;

commit;
