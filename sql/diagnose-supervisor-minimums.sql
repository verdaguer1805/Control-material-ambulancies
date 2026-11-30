-- Diagnóstico de SOLO LECTURA. No cambia permisos, mínimos ni existencias.
-- Copiar el resultado completo para adaptar la migración a las funciones instaladas.
with wanted(signature) as (
 values
 ('public.set_inventory_minimums_optimistic(text,jsonb,jsonb)'),
 ('public.set_safety_percentages_optimistic(text,jsonb,jsonb)'),
 ('public.set_inventory_safety_percentages(text,jsonb)'),
 ('public.set_expansion_safety_percentages(text,jsonb)'),
 ('public.require_admin_warehouse(text)'),
 ('public.admin_has_role(text[])')
), definitions as (
 select w.signature as funcio,
        p.oid is not null as existeix,
        p.prosecdef as security_definer,
        p.proconfig as configuracio,
        pg_get_functiondef(p.oid) as definicio
 from wanted w
 left join pg_proc p on p.oid=to_regprocedure(w.signature)
)
select jsonb_build_object(
 'funcions', (select jsonb_agg(to_jsonb(d) order by d.funcio) from definitions d),
 'columnes_sessio', (
   select jsonb_agg(c.column_name order by c.ordinal_position)
   from information_schema.columns c
   where c.table_schema='public' and c.table_name='admin_access_sessions'
 ),
 'helper_nou_existeix', to_regprocedure('public.require_admin_minimum_warehouse(text)') is not null
) as diagnostic_minims;
