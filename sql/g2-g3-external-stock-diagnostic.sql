-- READ-ONLY diagnostic. Does not update or delete anything.
-- G2/G3 units remain available for checklists/inoperativities but must not
-- count as Falck stock units or consume Falck warehouse material.

select
  w.lot,
  w.zone,
  a.unit,
  w.name as warehouse_name,
  a.warehouse_id
from public.unit_warehouse_assignments a
join public.warehouses w on w.id=a.warehouse_id
where upper(trim(a.unit)) ~ '^G[23]'
order by w.lot,w.zone,a.unit;

with desired as (
  select
    w.id as warehouse_id,
    w.lot,
    w.zone,
    w.name,
    w.kind,
    x.unit_count as current_unit_count,
    count(a.unit) filter (
      where upper(trim(a.unit)) !~ '^G[23]'
        and upper(trim(a.unit)) not like 'MATERIAL SUPERVISOR ·%'
    )::integer as desired_unit_count
  from public.warehouses w
  join public.expansion_warehouse_weights x on x.warehouse_id=w.id
  left join public.unit_warehouse_assignments a on a.warehouse_id=w.id
  where w.lot='Lot 5 · Girona - Alt Maresme'
    and w.zone in ('Figueres','Girona','Blanes')
  group by w.id,w.lot,w.zone,w.name,w.kind,x.unit_count
)
select *
from desired
where current_unit_count is distinct from desired_unit_count
order by zone,kind,name;

with desired as (
  select
    w.id as warehouse_id,
    w.lot,
    w.zone,
    w.name,
    w.kind,
    x.unit_count as current_unit_count,
    count(a.unit) filter (
      where upper(trim(a.unit)) !~ '^G[23]'
        and upper(trim(a.unit)) not like 'MATERIAL SUPERVISOR ·%'
    )::integer as desired_unit_count
  from public.warehouses w
  join public.expansion_warehouse_weights x on x.warehouse_id=w.id
  left join public.unit_warehouse_assignments a on a.warehouse_id=w.id
  where w.lot='Lot 5 · Girona - Alt Maresme'
    and w.zone in ('Figueres','Girona','Blanes')
  group by w.id,w.lot,w.zone,w.name,w.kind,x.unit_count
),
minimum_changes as (
  select
    d.zone,d.name,d.kind,d.warehouse_id,
    i.material,
    i.minimum_quantity as current_minimum,
    coalesce(b.minimum_quantity,0)*d.desired_unit_count as desired_minimum,
    i.quantity as stock_quantity,
    i.minimum_base_quantity as current_base_minimum,
    coalesce(b.minimum_quantity,0)*d.desired_unit_count as desired_base_minimum
  from desired d
  join public.warehouse_inventory i on i.warehouse_id=d.warehouse_id
  left join public.expansion_material_baselines b on b.material=i.material
  where d.current_unit_count is distinct from d.desired_unit_count
    and d.kind='subwarehouse'
)
select *
from minimum_changes
where current_minimum is distinct from desired_minimum
   or current_base_minimum is distinct from desired_base_minimum
order by zone,name,material;

select
  'CONFIRM_BEFORE_WRITE' as next_step,
  'Review the three result sets. No data has been changed.' as message;
