-- IDENTIDAD Y TRAZABILIDAD ADMIN. Ejecutar completo; no contiene codigos.
-- No cambia roles, zonas, sesiones, permisos ni registros historicos.
-- Las identidades se fotografian al realizar la accion, no al consultarla.
begin;
set local lock_timeout='3s';
set local statement_timeout='30s';

create temporary table trace_permissions_before on commit drop as
 select p.oid,p.prosrc,p.proacl,p.prosecdef,p.proconfig from pg_proc p
 join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','app_private');
create temporary table trace_codes_before on commit drop as select * from app_private.admin_access_codes;
create temporary table trace_sessions_before on commit drop as select * from public.admin_access_sessions;

create table if not exists app_private.admin_profile_names(
 access_key text primary key, display_name text not null check(length(display_name) between 1 and 100)
);
alter table app_private.admin_profile_names enable row level security;
revoke all on app_private.admin_profile_names from public,anon,authenticated;
insert into app_private.admin_profile_names values
 ('fran_suarez','Fran Suarez'),('zoraida','Zoraida'),('picornell','SOTS-CAP PICORNELL')
on conflict(access_key) do nothing;

create or replace function app_private.admin_identity_name(p_key text,p_role text,p_zone text)
returns text language sql stable security definer set search_path='' as $$
 select coalesce((select display_name from app_private.admin_profile_names where access_key=p_key),
 case when p_role='owner' then case when p_key='owner' then 'Propietario principal' else 'Propietario · '||coalesce(p_key,'sin perfil identificado') end
 when p_role='logistics' then 'Logística'
 when p_role='supervisor' then 'Supervisión '||coalesce(p_zone,p_key,'sin zona')
 when p_role='reports_viewer' then 'SOTS-CAP '||upper(coalesce(p_key,'sin perfil identificado'))
 else coalesce(p_role,'Perfil no identificado') end)
$$;
revoke all on function app_private.admin_identity_name(text,text,text) from public,anon,authenticated;

create or replace function app_private.current_admin_identity()
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('version',1,'user_id',s.user_id,'profile_key',s.access_key,
 'name',app_private.admin_identity_name(s.access_key,s.role,s.zone),'role',s.role,'zone',s.zone)
 from public.admin_access_sessions s where s.user_id=auth.uid() and s.expires_at>now()
$$;
revoke all on function app_private.current_admin_identity() from public,anon,authenticated;

-- Modify only the identity expression. Preserve all capability/scope checks.
do $display$
declare d text; anchor text;
begin
 d:=replace(pg_get_functiondef('public.current_admin_access()'::regprocedure),chr(13),'');
 if position('/* admin_identity_trace_v1 */' in d)=0 then
  anchor:=substring(d from $pattern$'display_name',case\s+when access_key='zoraida' then 'Zoraida'\s+when role='reports_viewer' then 'SOTS-CAP PICORNELL'\s+else null\s+end$pattern$);
  if anchor is null or length(d)-length(replace(d,anchor,''))<>length(anchor) then raise exception 'ADMIN_DISPLAY_DEFINITION_REVIEW_REQUIRED'; end if;
  d:=replace(d,anchor,$replacement$/* admin_identity_trace_v1 */ 'profile_key',access_key,'display_name',app_private.admin_identity_name(access_key,role,zone)$replacement$);
  execute d;
 end if;
end $display$;

alter table public.stock_movements add column if not exists actor_identity jsonb;
alter table public.device_authorization_audit add column if not exists actor_identity jsonb;
alter table public.auditor_access_history add column if not exists actor_identity jsonb;
alter table public.consumption_corrections add column if not exists actor_identity jsonb;
alter table public.tsnu_consumption_corrections add column if not exists actor_identity jsonb;
alter table app_private.warehouse_replenishment_requests add column if not exists actor_identity jsonb;

do $stock_preflight$
begin
 if not exists(select 1 from pg_trigger where tgrelid='public.stock_movements'::regclass
  and tgfoid='app_private.stamp_admin_movement_name()'::regprocedure and not tgisinternal and tgenabled='O') then
  raise exception 'STOCK_IDENTITY_TRIGGER_REVIEW_REQUIRED';
 end if;
 if position('/* stock_identity_trace_v1 */' in pg_get_functiondef('app_private.stamp_admin_movement_name()'::regprocedure))=0
 and md5(pg_get_functiondef('app_private.stamp_admin_movement_name()'::regprocedure))<>'a62412270f7031c65fb9bb1f3f0096d5' then
  raise exception 'STOCK_IDENTITY_DEFINITION_REVIEW_REQUIRED';
 end if;
end $stock_preflight$;
create or replace function app_private.stamp_admin_movement_name()
returns trigger language plpgsql security definer set search_path='' as $$
declare identity jsonb; /* stock_identity_trace_v1 */
begin
 new.actor_identity:=null;
 -- Unit/auditor consumption does not inherit a stale admin session's name.
 if new.performed_role not in ('owner','supervisor','logistics','reports_viewer') or new.performed_role is null then return new; end if;
 identity:=app_private.current_admin_identity();
 if identity is not null and new.performed_role=identity->>'role'
  and (new.actor_user_id is null or new.actor_user_id=auth.uid())
  and (new.performed_role<>'reports_viewer' or public.admin_manages_warehouse(new.warehouse_id)) then
  new.performed_name:=identity->>'name';
  new.actor_user_id:=auth.uid();
  new.actor_identity:=identity;
 end if;
 return new;
end $$;
revoke all on function app_private.stamp_admin_movement_name() from public,anon,authenticated;

create or replace function app_private.stamp_admin_event_identity()
returns trigger language plpgsql security definer set search_path='' as $$
declare identity jsonb; row_data jsonb:=to_jsonb(new);
begin
 new.actor_identity:=null;
 if row_data->>'actor_user_id' is distinct from auth.uid()::text then return new; end if;
 -- Activation uses the mobile activation code, not necessarily an admin login.
 if tg_table_name='device_authorization_audit' and row_data->>'actor_role' not in ('owner','supervisor','logistics','reports_viewer') then return new; end if;
 -- Self authorizations and leaving auditor mode must not be attributed to an
 -- unrelated admin session on the same browser. Existing actor IDs remain.
 if tg_table_name='auditor_access_history' and row_data->>'action' not in ('revoke','enable') then return new; end if;
 identity:=app_private.current_admin_identity();
 if identity is not null and (not (row_data ? 'actor_role') or row_data->>'actor_role'=identity->>'role') then
  new.actor_identity:=identity;
 end if;
 return new;
end $$;
revoke all on function app_private.stamp_admin_event_identity() from public,anon,authenticated;
do $event_triggers$
declare target text;
begin
 foreach target in array array['public.device_authorization_audit','public.auditor_access_history','public.consumption_corrections','public.tsnu_consumption_corrections','app_private.warehouse_replenishment_requests'] loop
  execute format('drop trigger if exists stamp_admin_event_identity on %s',target);
  execute format('create trigger stamp_admin_event_identity before insert on %s for each row execute function app_private.stamp_admin_event_identity()',target);
 end loop;
end $event_triggers$;

-- Configuration changes previously without a named history (minimums,
-- material settings, warehouse/unit assignments and admin configuration).
-- Private log, safe allowlisted fields only. NEVER stores codes or hashes.
create table if not exists app_private.admin_configuration_history(
 id bigint generated always as identity primary key,
 created_at timestamptz not null default clock_timestamp(),
 transaction_id bigint not null default txid_current(),
 source_table text not null, action text not null,
 actor_identity jsonb not null, before_values jsonb, after_values jsonb
);
alter table app_private.admin_configuration_history enable row level security;
revoke all on app_private.admin_configuration_history from public,anon,authenticated;
create index if not exists admin_configuration_history_created on app_private.admin_configuration_history(created_at desc);

create or replace function app_private.trace_admin_configuration()
returns trigger language plpgsql security definer set search_path='' as $$
declare b jsonb; a jsonb; identity jsonb;
begin
 if tg_op<>'INSERT' then select coalesce(jsonb_object_agg(key,value),'{}'::jsonb) into b from jsonb_each(to_jsonb(old)) where key=any(string_to_array(tg_argv[0],',')); end if;
 if tg_op<>'DELETE' then select coalesce(jsonb_object_agg(key,value),'{}'::jsonb) into a from jsonb_each(to_jsonb(new)) where key=any(string_to_array(tg_argv[0],',')); end if;
 -- Credential changes are recorded as a boolean, never the secret itself.
 if tg_op='UPDATE' and tg_table_name in ('admin_access_codes','admin_security','app_security_config') and
   (to_jsonb(old)->'code_hash' is distinct from to_jsonb(new)->'code_hash'
    or to_jsonb(old)->'admin_pin' is distinct from to_jsonb(new)->'admin_pin'
    or to_jsonb(old)->'owner_code' is distinct from to_jsonb(new)->'owner_code'
    or to_jsonb(old)->'activation_code_hash' is distinct from to_jsonb(new)->'activation_code_hash') then
  a:=a||jsonb_build_object('credential_changed',true);
 end if;
 if tg_op='UPDATE' and b is not distinct from a then return null;end if;
 identity:=app_private.current_admin_identity();
 if identity is null then
  identity:=jsonb_build_object('version',1,'user_id',auth.uid(),'profile_key',null,
   'name',case when auth.uid() is null then 'SQL / mantenimiento (sin identidad personal)' else 'Dispositivo · '||left(auth.uid()::text,8) end,
   'role',case when auth.uid() is null then 'maintenance' else 'device' end,'zone',null);
 end if;
 insert into app_private.admin_configuration_history(source_table,action,actor_identity,before_values,after_values)
 values(tg_table_schema||'.'||tg_table_name,tg_op,identity,b,a);
 return null;
end $$;
revoke all on function app_private.trace_admin_configuration() from public,anon,authenticated;

do $configuration_triggers$
declare r record;
begin
 for r in select * from (values
 ('public.material_settings','material,supply_type,unit_visible'),
 ('public.material_scope_settings','lot,zone,material,supply_type,unit_visible'),
 ('public.warehouses','id,lot,zone,name,kind'),
 ('public.unit_supervision_zones','unit,zone'),
 ('public.unit_warehouse_assignments','unit,warehouse_id'),
 ('public.tsnu_units','lot,zone,unit,active'),
 ('public.tsnu_unit_assignments','lot,zone,unit,warehouse_id,checklist_version'),
 ('public.expansion_warehouse_weights','warehouse_id,unit_count'),
 ('public.expansion_material_baselines','material,minimum_quantity'),
 ('app_private.admin_lot_management','access_key,lot,devices,inventory'),
 ('app_private.admin_access_codes','access_key,role,zone'),
 ('app_private.admin_security','singleton'),
 ('public.app_security_config','singleton,enforcement_enabled,authorization_version'),
 ('app_private.admin_profile_names','access_key,display_name')
 ) specs(target,fields) loop
  if to_regclass(r.target) is null then raise exception 'TRACE_TABLE_MISSING: %',r.target;end if;
  execute format('drop trigger if exists trace_admin_configuration on %s',r.target);
  execute format('create trigger trace_admin_configuration after insert or update or delete on %s for each row execute function app_private.trace_admin_configuration(%L)',r.target,r.fields);
 end loop;
end $configuration_triggers$;
-- No trigger on normal stock quantity changes, polling, checklists or drafts.
drop trigger if exists trace_admin_minimums on public.warehouse_inventory;
create trigger trace_admin_minimums after update of minimum_quantity,minimum_base_quantity,safety_percentage
 on public.warehouse_inventory for each row
 when (old.minimum_quantity is distinct from new.minimum_quantity or old.minimum_base_quantity is distinct from new.minimum_base_quantity or old.safety_percentage is distinct from new.safety_percentage)
 execute function app_private.trace_admin_configuration('warehouse_id,material,minimum_quantity,minimum_base_quantity,safety_percentage');

-- Additive read RPC: identical authorization and lot filtering to v1.
-- Old PWA versions keep using the unchanged original endpoint.
do $device_read$
declare d text;
begin
 d:=pg_get_functiondef('public.list_device_authorization_audit_for_admin()'::regprocedure);
 if position('a.actor_zone,a.created_at' in d)=0 or position('created_at timestamp with time zone)' in d)=0 then raise exception 'DEVICE_HISTORY_DEFINITION_REVIEW_REQUIRED';end if;
 d:=replace(d,'public.list_device_authorization_audit_for_admin()','public.list_device_authorization_audit_named_v1()');
 d:=replace(d,'created_at timestamp with time zone)','created_at timestamp with time zone, actor_name text, actor_profile_key text)');
 d:=replace(d,'a.actor_zone,a.created_at','a.actor_zone,a.created_at,a.actor_identity->>''name'',a.actor_identity->>''profile_key''');
 execute d;
end $device_read$;
revoke all on function public.list_device_authorization_audit_named_v1() from public,anon;
grant execute on function public.list_device_authorization_audit_named_v1() to authenticated;

-- No existing authorization logic, role assignments, sessions or code changed.
do $verify$
begin
 if exists(select * from app_private.admin_access_codes except select * from trace_codes_before)
 or exists(select * from trace_codes_before except select * from app_private.admin_access_codes)
 or exists(select * from public.admin_access_sessions except select * from trace_sessions_before)
 or exists(select * from trace_sessions_before except select * from public.admin_access_sessions) then raise exception 'PERMISSIONS_OR_SESSIONS_CHANGED_ROLLBACK';end if;
 if exists(select 1 from trace_permissions_before b join pg_proc p on p.oid=b.oid
 where (p.prosrc is distinct from b.prosrc and p.oid not in ('public.current_admin_access()'::regprocedure,'app_private.stamp_admin_movement_name()'::regprocedure,
 coalesce(to_regprocedure('app_private.admin_identity_name(text,text,text)'),0),coalesce(to_regprocedure('app_private.current_admin_identity()'),0),coalesce(to_regprocedure('app_private.stamp_admin_event_identity()'),0),coalesce(to_regprocedure('app_private.trace_admin_configuration()'),0),coalesce(to_regprocedure('public.list_device_authorization_audit_named_v1()'),0)))
 or p.proacl is distinct from b.proacl or p.prosecdef is distinct from b.prosecdef or p.proconfig is distinct from b.proconfig) then raise exception 'EXISTING_FUNCTION_PERMISSIONS_CHANGED_ROLLBACK';end if;
end $verify$;
commit;
select app_private.admin_identity_name('fran_suarez','owner',null)='Fran Suarez' as fran_name_ready,
 to_regprocedure('app_private.stamp_admin_event_identity()') is not null as admin_trace_ready,
 exists(select 1 from pg_trigger where tgrelid='public.stock_movements'::regclass and tgfoid='app_private.stamp_admin_movement_name()'::regprocedure and not tgisinternal and tgenabled='O') as stock_trace_ready,
 to_regprocedure('public.list_device_authorization_audit_named_v1()') is not null as device_history_names_ready,
 true as permissions_preserved;
