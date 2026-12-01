-- One operational role per authenticated mobile, across every lot and zone.
-- Execute the whole file. Installation changes NO grants, drafts, stock or codes.
-- Admin sessions are independent; this concerns unit versus mobile-auditor only.
begin;
set local lock_timeout='3s';
set local statement_timeout='30s';

create table if not exists app_private.mobile_profile_transition_receipts (
 user_id uuid not null references auth.users(id), request_id uuid not null,
 request jsonb not null, resulting_snapshot jsonb not null,
 created_at timestamptz not null default clock_timestamp(),
 primary key(user_id,request_id)
);
alter table app_private.mobile_profile_transition_receipts enable row level security;
revoke all on app_private.mobile_profile_transition_receipts from public,anon,authenticated;

-- Preserve each installed implementation verbatim, including current credential,
-- scope, rate-limit, recovery and pending-work rules. Wrap only its entry point.
-- Missing/prior incompatible definitions abort the entire installation.
do $migration$
declare f record; source_oid regprocedure; backup regprocedure; definition text;
 args text; result_type text; call_args text; prelude text; uid_expr text;
begin
 for f in select * from (values
  ('public','authorize_mobile_auditor','text,text,text,text,text,boolean','AUDITOR_ACTIVE_ASSIGNMENT_RETRY_V2'),
  ('public','activate_device','text,text,text','check_access_attempt'),
  ('public','enable_mobile_auditor','uuid','AUDITOR_RECOVERY_SCOPE_MISMATCH'),
  ('public','revoke_mobile_auditor','uuid','auditor_access_history'),
  ('public','revoke_mobile_auditor_checked','uuid,integer,timestamp with time zone','AUDITOR_ACCESS_CHANGED'),
  ('public','leave_mobile_auditor','','auditor_access_history'),
  ('public','start_tsnu_shift','uuid,timestamp with time zone','require_current_tsnu_device'),
  ('public','recover_my_tsnu_session','text,uuid','RECOVERY_SCOPE_MISMATCH'),
  ('public','revoke_authorized_device_for_admin','uuid','device_authorization_audit'),
  ('app_private','require_operability_unit','text,text','OPERABILITY_SCOPE_CHANGED')
 )t(schema_name,function_name,signature,required_marker)
 loop
  source_oid:=to_regprocedure(format('%I.%I(%s)',f.schema_name,f.function_name,f.signature));
  if source_oid is null then raise exception 'MOBILE_PROFILE_DEFINITION_REVIEW_REQUIRED: %.%',f.schema_name,f.function_name; end if;
  definition:=pg_get_functiondef(source_oid);
  backup:=to_regprocedure(format('app_private.mobile_v1_%I(%s)',f.function_name,f.signature));
  if position('MOBILE_PROFILE_SERIALIZED_V1' in definition)>0 then
   if backup is null then raise exception 'MOBILE_PROFILE_ORIGINAL_MISSING: %',f.function_name; end if;
   execute format('revoke all on function app_private.mobile_v1_%I(%s) from public,anon,authenticated',f.function_name,f.signature);
   continue;
  end if;
  if backup is not null or position(f.required_marker in definition)=0
   or not (select prosecdef from pg_proc where pg_proc.oid=source_oid)
   or (f.function_name='authorize_mobile_auditor' and position('AUDITOR_SAME_ASSIGNMENT_RECOVERY_V1' in definition)=0)
  then raise exception 'MOBILE_PROFILE_DEFINITION_REVIEW_REQUIRED: %.%',f.schema_name,f.function_name; end if;
  execute replace(definition,'FUNCTION '||f.schema_name||'.'||f.function_name||'(',
    'FUNCTION app_private.mobile_v1_'||f.function_name||'(');
  execute format('revoke all on function app_private.mobile_v1_%I(%s) from public,anon,authenticated',f.function_name,f.signature);
  select pg_get_function_arguments(source_oid),pg_get_function_result(source_oid),
   (select string_agg(quote_ident(n),',' order by i) from unnest(proargnames) with ordinality a(n,i))
   into args,result_type,call_args from pg_proc where pg_proc.oid=source_oid;
  uid_expr:=case when f.function_name in ('enable_mobile_auditor','revoke_mobile_auditor','revoke_mobile_auditor_checked','revoke_authorized_device_for_admin') then 'p_user_id' else 'auth.uid()' end;
  prelude:='if auth.uid() is null then raise exception ''Authentication required''; end if;'
   ||' if '||uid_expr||' is null then raise exception ''MOBILE_PROFILE_INVALID_REQUEST''; end if;'
   ||' perform pg_advisory_xact_lock(hashtextextended('||uid_expr||'::text,894));';
  if f.function_name='authorize_mobile_auditor' then
   prelude:=prelude||' if exists(select 1 from public.device_authorizations where user_id=auth.uid() and active) then raise exception ''MOBILE_UNIT_PROFILE_ACTIVE''; end if;'
    ||' if exists(select 1 from public.tsnu_shift_sessions where user_id=auth.uid() and ended_at is null) then raise exception ''MOBILE_UNIT_WORK_PENDING''; end if;';
   -- Never allow an older client to silently close a TSNU guard while changing role.
   call_args:='p_code,p_full_name,p_lot,p_zone,p_warehouse_id,false';
  elsif f.function_name in ('activate_device','start_tsnu_shift','recover_my_tsnu_session','require_operability_unit') then
   prelude:=prelude||' if exists(select 1 from public.auditor_devices where user_id=auth.uid() and active) then raise exception ''MOBILE_AUDITOR_PROFILE_ACTIVE''; end if;';
   if f.function_name='activate_device' then
    prelude:=prelude||' if exists(select 1 from public.auditor_audit_drafts where user_id=auth.uid() and submitted_at is null)'
     ||' or exists(select 1 from public.auditor_material_drafts d cross join lateral jsonb_each_text(d.materials)m where d.user_id=auth.uid() and m.value::numeric>0)'
     ||' then raise exception ''AUDITOR_PENDING_WORK''; end if;';
   end if;
  end if;
  execute format('create or replace function %I.%I(%s) returns %s language plpgsql volatile security definer set search_path='''' set lock_timeout=''3s'' as $wrapper$ begin -- MOBILE_PROFILE_SERIALIZED_V1
   %s return app_private.mobile_v1_%I(%s); end $wrapper$;',
   f.schema_name,f.function_name,args,result_type,prelude,f.function_name,coalesce(call_args,''));
  execute format('revoke all on function %I.%I(%s) from public,anon',f.schema_name,f.function_name,f.signature);
  if f.schema_name='public' then
   execute format('grant execute on function %I.%I(%s) to authenticated',f.schema_name,f.function_name,f.signature);
  else
   execute format('revoke all on function %I.%I(%s) from authenticated',f.schema_name,f.function_name,f.signature);
  end if;
 end loop;
end $migration$;

create or replace function public.get_my_mobile_profile_state()
returns jsonb language plpgsql volatile security definer set search_path='' set lock_timeout='3s' as $$
declare d public.device_authorizations%rowtype; a public.auditor_devices%rowtype;
 c public.app_security_config%rowtype; unit_state jsonb; auditor_state jsonb;
 role_name text; snap jsonb; open_ids jsonb; unit_work integer; audits integer; materials boolean;
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,894));
 -- Also serialize an activation on ANOTHER phone replacing this unit's grant.
 select * into d from public.device_authorizations where user_id=auth.uid() for update;
 select * into a from public.auditor_devices where user_id=auth.uid() for update;
 select * into c from public.app_security_config where singleton=true;
 if d.user_id is not null then
  unit_state:=jsonb_build_object('unit',d.unit,'lot',d.lot,'active',d.active,
   'authorization_version',d.authorization_version,'activated_at',d.activated_at,
   'current_version',c.authorization_version,'enforcement_enabled',c.enforcement_enabled,
   'authorized_current',d.active and d.authorization_version=c.authorization_version);
 end if;
 if a.user_id is not null then
  auditor_state:=jsonb_build_object('user_id',a.user_id,'full_name',a.full_name,
   'lot',a.lot,'zone',a.zone,'warehouse_id',a.warehouse_id,'active',a.active,
   'revision',a.revision,'updated_at',a.updated_at);
 end if;
 role_name:=case when coalesce(d.active,false) and coalesce(a.active,false) then 'conflict'
  when coalesce(d.active,false) then 'unit' when coalesce(a.active,false) then 'auditor' else 'none' end;
 select coalesce(jsonb_agg(id order by id),'[]') into open_ids
 from public.tsnu_shift_sessions where user_id=auth.uid() and ended_at is null;
 -- SVB/BP server records are confirmed submissions, not drafts. Offline unit
 -- drafts/outboxes must ALSO be checked on the client immediately before switch.
 select count(*) into unit_work from public.tsnu_shift_sessions
 where user_id=auth.uid() and checklist_submitted_at is null
 and checklist_answers is not null and checklist_answers not in ('{}'::jsonb,'[]'::jsonb,'null'::jsonb);
 unit_work:=unit_work+(select count(*) from public.unit_operability_incidents
  where lot=d.lot and unit=d.unit and ended_at is null);
 select count(*) into audits from public.auditor_audit_drafts where user_id=auth.uid() and submitted_at is null;
 select exists(select 1 from public.auditor_material_drafts m cross join lateral jsonb_each_text(m.materials)x
  where m.user_id=auth.uid() and x.value::numeric>0) into materials;
 snap:=jsonb_build_object('version',1,'user_id',auth.uid(),'unit',unit_state,'auditor',auditor_state,'open_tsnu_ids',open_ids);
 return jsonb_build_object('version',1,'user_id',auth.uid(),'role',role_name,'snapshot',snap,
  'unit',unit_state,'auditor',auditor_state,'pending',jsonb_build_object('auditor_audits',audits,
   'auditor_materials',materials,'open_tsnu',jsonb_array_length(open_ids),'unit_server_work',unit_work),
  'can_switch_to_auditor',role_name='unit' and jsonb_array_length(open_ids)=0 and unit_work=0);
end $$;

create or replace function public.switch_my_unit_to_auditor(
 p_request_id uuid,p_expected_snapshot jsonb,p_code text,p_full_name text,
 p_lot text,p_zone text,p_warehouse_id text
) returns jsonb language plpgsql volatile security definer set search_path='' set lock_timeout='3s' as $$
declare current_state jsonb; result jsonb; normalized text; request_body jsonb;
 receipt app_private.mobile_profile_transition_receipts%rowtype;
 old_device public.device_authorizations%rowtype;
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 if p_request_id is null or p_expected_snapshot is null or jsonb_typeof(p_expected_snapshot)<>'object'
  or octet_length(p_expected_snapshot::text)>8192
 then raise exception 'MOBILE_PROFILE_INVALID_REQUEST'; end if;
 normalized:=regexp_replace(btrim(coalesce(p_full_name,'')),'\s+',' ','g');
 request_body:=jsonb_build_object('snapshot',p_expected_snapshot,'target',jsonb_build_object(
  'full_name',normalized,'lot',p_lot,'zone',p_zone,'warehouse_id',p_warehouse_id));
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,894));
 current_state:=public.get_my_mobile_profile_state();
 select * into receipt from app_private.mobile_profile_transition_receipts
 where user_id=auth.uid() and request_id=p_request_id;
 if found then
  if receipt.request is distinct from request_body then raise exception 'MOBILE_TRANSITION_REQUEST_REUSED'; end if;
  -- Lost reply retry is read-only. A later revocation/reassignment/activation
  -- invalidates it; replay must NEVER resurrect or revert a later permission.
  if current_state->>'role'<>'auditor' or current_state->'snapshot' is distinct from receipt.resulting_snapshot
  then raise exception 'MOBILE_PROFILE_CHANGED'; end if;
  result:=public.get_my_auditor_profile();
  if (result->>'verified')::boolean is distinct from true then raise exception 'MOBILE_PROFILE_CHANGED'; end if;
  return result;
 end if;
 if current_state->>'role'='conflict' then raise exception 'MOBILE_PROFILE_CONFLICT'; end if;
 if current_state->'snapshot' is distinct from p_expected_snapshot or current_state->>'role'<>'unit'
 then raise exception 'MOBILE_PROFILE_CHANGED'; end if;
 if (current_state->>'can_switch_to_auditor')::boolean is distinct from true
 then raise exception 'MOBILE_UNIT_WORK_PENDING'; end if;
 select * into strict old_device from public.device_authorizations where user_id=auth.uid() for update;
 -- The old authorization implementation already validates code, role/zone,
 -- warehouse and pending revision. Make only THIS unit grant inactive inside
 -- the transaction so its same-assignment recovery branch can safely run.
 update public.device_authorizations set active=false where user_id=auth.uid();
 result:=app_private.mobile_v1_authorize_mobile_auditor(p_code,normalized,p_lot,p_zone,p_warehouse_id,false);
 if result ? 'error' then
  -- Return, not RAISE: failed-code/lock counters must commit, but no role change.
  update public.device_authorizations set active=old_device.active where user_id=auth.uid();
  return result;
 end if;
 if (result->>'verified')::boolean is distinct from true or result->>'user_id' is distinct from auth.uid()::text
  or result->>'full_name' is distinct from normalized or result->>'lot' is distinct from p_lot
  or result->>'zone' is distinct from p_zone or result->>'warehouse_id' is distinct from p_warehouse_id
 then raise exception 'MOBILE_PROFILE_CONFIRMATION_FAILED'; end if;
 insert into public.device_authorization_audit(event_type,unit,lot,target_user_id,actor_user_id,actor_role)
 values('manual_revocation',old_device.unit,old_device.lot,auth.uid(),auth.uid(),'explicit_unit_to_auditor');
 current_state:=public.get_my_mobile_profile_state();
 if current_state->>'role'<>'auditor' then raise exception 'MOBILE_PROFILE_CONFIRMATION_FAILED'; end if;
 insert into app_private.mobile_profile_transition_receipts(user_id,request_id,request,resulting_snapshot)
 values(auth.uid(),p_request_id,request_body,current_state->'snapshot');
 return result;
end $$;

revoke all on function public.get_my_mobile_profile_state() from public,anon;
revoke all on function public.switch_my_unit_to_auditor(uuid,jsonb,text,text,text,text,text) from public,anon;
grant execute on function public.get_my_mobile_profile_state() to authenticated;
grant execute on function public.switch_my_unit_to_auditor(uuid,jsonb,text,text,text,text,text) to authenticated;
commit;

select to_regprocedure('public.get_my_mobile_profile_state()') is not null as mobile_profile_state_ready,
 to_regprocedure('public.switch_my_unit_to_auditor(uuid,jsonb,text,text,text,text,text)') is not null as mobile_profile_switch_ready,
 position('MOBILE_PROFILE_SERIALIZED_V1' in pg_get_functiondef(to_regprocedure('public.activate_device(text,text,text)')))>0
  and position('MOBILE_PROFILE_SERIALIZED_V1' in pg_get_functiondef(to_regprocedure('public.enable_mobile_auditor(uuid)')))>0 as mobile_profile_exclusivity_ready,
 position('MOBILE_PROFILE_SERIALIZED_V1' in pg_get_functiondef(to_regprocedure('public.start_tsnu_shift(uuid,timestamp with time zone)')))>0
  and position('MOBILE_PROFILE_SERIALIZED_V1' in pg_get_functiondef(to_regprocedure('public.recover_my_tsnu_session(text,uuid)')))>0 as mobile_profile_tsnu_ready;
