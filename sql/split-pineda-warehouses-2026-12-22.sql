-- Pineda de Mar: two physical stock points, one population.
-- Keeps all historical movements/checklists. Existing stock stays in Pineda G443/G445;
-- the new Pineda G444 warehouse starts with zero quantity and one-unit minimums.
begin;
set local lock_timeout='3s';
set local statement_timeout='30s';

lock table public.warehouses,
           public.expansion_warehouse_weights,
           public.warehouse_inventory,
           public.unit_warehouse_assignments
in share row exclusive mode;

do $$
declare
  l constant text := 'Lot 5 · Girona - Alt Maresme';
  old_id constant text := 'lot5_blanes_pineda_de_mar';
  new_id constant text := 'lot5_blanes_pineda_de_mar_2';
  v_count integer;
begin
  if not exists (
    select 1 from public.warehouses
    where id=old_id and lot=l and zone='Blanes' and name='Pineda de Mar' and kind='subwarehouse'
  ) then raise exception 'PINEDA_ORIGINAL_NOT_VERIFIED'; end if;
  if exists (select 1 from public.warehouses where id=new_id)
     or exists (select 1 from public.warehouses where lot=l and zone='Blanes' and name in ('Pineda G443/G445','Pineda G444'))
  then raise exception 'PINEDA_SPLIT_ALREADY_EXISTS'; end if;
  if (select unit_count from public.expansion_warehouse_weights where warehouse_id=old_id) is distinct from 3
  then raise exception 'PINEDA_ORIGINAL_UNIT_COUNT_NOT_THREE'; end if;
  if exists (
    select 1 from public.unit_warehouse_assignments
    where unit in ('G443','G444','G445') and warehouse_id is distinct from old_id
  ) then raise exception 'PINEDA_ASSIGNMENTS_NOT_AS_EXPECTED'; end if;
  select count(*) into v_count from public.warehouse_inventory where warehouse_id=old_id;
  if v_count <> 145 then raise exception 'PINEDA_INVENTORY_NOT_145'; end if;
  if (select count(*) from public.expansion_material_baselines) <> 145
  then raise exception 'EXPANSION_BASELINES_NOT_READY'; end if;
end $$;

-- Keep the existing warehouse ID so all old movements/checklists remain linked.
update public.warehouses
set name='Pineda G443/G445'
where id='lot5_blanes_pineda_de_mar';

insert into public.warehouses(id,lot,zone,name,kind)
values ('lot5_blanes_pineda_de_mar_2',
        'Lot 5 · Girona - Alt Maresme','Blanes','Pineda G444','subwarehouse');

update public.expansion_warehouse_weights
set unit_count=2
where warehouse_id='lot5_blanes_pineda_de_mar';

insert into public.expansion_warehouse_weights(warehouse_id,unit_count)
values ('lot5_blanes_pineda_de_mar_2',1);

-- Copy the 145 configured materials, but deliberately do not copy stock.
insert into public.warehouse_inventory(
  warehouse_id,material,quantity,minimum_quantity,minimum_base_quantity,
  safety_percentage,pending_replenishment,updated_at
)
select 'lot5_blanes_pineda_de_mar_2',
       b.material,
       0,
       b.minimum_quantity,
       b.minimum_quantity,
       coalesce(old_i.safety_percentage,30),
       0,
       now()
from public.expansion_material_baselines b
left join public.warehouse_inventory old_i
  on old_i.warehouse_id='lot5_blanes_pineda_de_mar'
 and old_i.material=b.material;

-- Re-scale the original point from three units to two, without touching quantity.
update public.warehouse_inventory i
set minimum_base_quantity=b.minimum_quantity*2,
    minimum_quantity=b.minimum_quantity*2,
    updated_at=now()
from public.expansion_material_baselines b
where i.warehouse_id='lot5_blanes_pineda_de_mar'
  and b.material=i.material;

update public.unit_warehouse_assignments
set warehouse_id='lot5_blanes_pineda_de_mar_2'
where unit='G444' and warehouse_id='lot5_blanes_pineda_de_mar';

-- Keep the Blanes central safety totals coherent with the two subwarehouses.
do $$
declare v_material text;
begin
  for v_material in
    select material from public.warehouse_inventory
    where warehouse_id in ('lot5_blanes_pineda_de_mar','lot5_blanes_pineda_de_mar_2')
    order by material
  loop
    perform public.recalculate_expansion_central('lot5_blanes_pineda_de_mar',v_material);
  end loop;
end $$;

-- Verification: two named warehouses, correct units, 145 configured materials,
-- stock preserved in point 1 and zero in point 2.
with inv as (
  select warehouse_id,count(*)::integer as materials,
         coalesce(sum(quantity),0)::integer as stock_total,
         coalesce(sum(minimum_quantity),0)::integer as minimum_total
  from public.warehouse_inventory
  where warehouse_id in ('lot5_blanes_pineda_de_mar','lot5_blanes_pineda_de_mar_2')
  group by warehouse_id
), units as (
  select warehouse_id,string_agg(unit,',' order by unit) as units,
         count(*)::integer as unit_rows
  from public.unit_warehouse_assignments
  where unit in ('G443','G444','G445')
  group by warehouse_id
)
select w.name,w.id,x.unit_count,inv.materials,inv.stock_total,inv.minimum_total,
       units.units,units.unit_rows
from public.warehouses w
join public.expansion_warehouse_weights x on x.warehouse_id=w.id
left join inv on inv.warehouse_id=w.id
left join units on units.warehouse_id=w.id
where w.id in ('lot5_blanes_pineda_de_mar','lot5_blanes_pineda_de_mar_2')
order by w.id;

commit;
