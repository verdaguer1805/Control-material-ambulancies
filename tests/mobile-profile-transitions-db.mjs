// Isolated PostgreSQL regression: real repository function bodies, synthetic data.
// No network, production connection, real credentials or mobile notifications.
import {PGlite} from '../tmp/warehouse-db-test/node_modules/@electric-sql/pglite/dist/index.js';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const db=new PGlite(),id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const phone=id(1),other=id(2),owner=id(3),supervisor=id(4),logistics=id(5),fresh=id(6);
const read=p=>readFileSync(new URL(`../${p}`,import.meta.url),'utf8');
const migration=read('sql/mobile-profile-transitions-v1.sql');
const scalar=async(q,args=[])=>Object.values((await db.query(q,args)).rows[0])[0];
const actor=uid=>scalar("select set_config('test.uid',$1,false)",[uid]);
function fn(source,schema,name){
 const match=source.match(new RegExp(`create or replace function ${schema}\\.${name}\\([\\s\\S]*?\\bas\\s+(\\$[A-Za-z_]*\\$)[\\s\\S]*?\\1;`,'i'));
 assert.ok(match,`${schema}.${name} source present`);return match[0];
}
const tables=['auditor_devices','auditor_access_attempts','auditor_access_history','auditor_audit_drafts','auditor_material_drafts','auditor_withdrawals','device_authorizations','device_authorization_audit','device_activation_attempts','app_security_config','tsnu_shift_sessions','unit_operability_incidents','warehouse_inventory','stock_movements','admin_access_sessions','app_private.admin_access_codes','app_private.access_attempt_limits'];
const rows=t=>scalar(`select coalesce(jsonb_agg(to_jsonb(x) order by to_jsonb(x)::text),'[]'::jsonb) from ${t} x`);
const allData=async()=>Object.fromEntries(await Promise.all(tables.map(async t=>[t,await rows(t)])));
const state=()=>scalar('select get_my_mobile_profile_state()');
const profile=()=>scalar('select get_my_auditor_profile()');
const authorize=(code='OwnerTest1',name='Marc Example',lot='Lot A',zone='Olot',warehouse='olot-c',close=false)=>scalar('select authorize_mobile_auditor($1,$2,$3,$4,$5,$6)',[code,name,lot,zone,warehouse,close]);
const activate=(unit='G216',lot='Lot A',code='876543210')=>scalar('select activate_device($1,$2,$3)',[code,unit,lot]);
const change=(request,snapshot,code='OwnerTest1',name='Marc Example',lot='Lot A',zone='Olot',warehouse='olot-c')=>scalar('select switch_my_unit_to_auditor($1,$2,$3,$4,$5,$6,$7)',[request,JSON.stringify(snapshot),code,name,lot,zone,warehouse]);
const receiptRows=()=>rows('app_private.mobile_profile_transition_receipts');
async function rejectUnchanged(run,pattern){const before=await allData(),receipts=await receiptRows();await assert.rejects(run,pattern);assert.deepEqual(await allData(),before);assert.deepEqual(await receiptRows(),receipts);}
try{
 await db.exec(`create schema auth;create schema app_private;create schema extensions;create role anon;create role authenticated;
 create table auth.users(id uuid primary key);insert into auth.users values ${[phone,other,owner,supervisor,logistics,fresh].map(x=>`('${x}')`).join(',')};
 create function auth.uid() returns uuid language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
 create function extensions.crypt(text,text) returns text language sql strict as $$select case when $1=$2 then $2 else 'not-the-code' end$$;
 create table app_private.admin_access_codes(access_key text primary key,role text,zone text,code_hash text);
 insert into app_private.admin_access_codes values('owner','owner',null,'OwnerTest1'),('fig','supervisor','Figueres','FigTest1'),('other','supervisor','Other zone','OtherTest1');
 create table admin_access_sessions(user_id uuid primary key,role text,zone text,expires_at timestamptz,created_at timestamptz default now());
 insert into admin_access_sessions values('${owner}','owner',null,now()+interval '1 day'),('${supervisor}','supervisor','Figueres',now()+interval '1 day'),('${logistics}','logistics',null,now()+interval '1 day');
 create function admin_has_role(text[]) returns boolean language sql as $$select exists(select 1 from public.admin_access_sessions where user_id=auth.uid() and role=any($1) and expires_at>now())$$;
 create function admin_can_access_zone(text) returns boolean language sql as $$select exists(select 1 from public.admin_access_sessions where user_id=auth.uid() and (role='owner' or role='supervisor' and zone=$1) and expires_at>now())$$;
 create function verify_admin_pin(text) returns boolean language sql as $$select $1='123456'$$;
 create table warehouses(id text primary key,lot text,zone text,name text,kind text);
 insert into warehouses values('olot-c','Lot A','Olot','Olot central','central'),('fig-c','Lot A','Figueres','Figueres central','central'),('other-c','Lot B','Other zone','Other central','central');
 create table unit_warehouse_assignments(unit text,warehouse_id text);insert into unit_warehouse_assignments values('G216','olot-c');
 create table warehouse_inventory(warehouse_id text,material text,quantity int,pending_replenishment int default 0,updated_at timestamptz,primary key(warehouse_id,material));
 insert into warehouse_inventory values('olot-c','Gasas',100,0,now());
 create table stock_movements(warehouse_id text,unit text,material text,delta int,movement_type text,operation_id uuid,performed_role text,performed_zone text,actor_user_id uuid);
 create table supervisor_vehicle_audits(id uuid primary key,lot text,zone text,supervisor text,auditor_id uuid,vehicle text,checklist_type text,items jsonb,received_at timestamptz default clock_timestamp());`);
 const device=read('supabase_device_security.sql');
 await db.exec(device.slice(device.indexOf('create table if not exists public.app_security_config'),device.indexOf('create or replace function public.get_device_authorization')));
 await db.exec(fn(device,'public','get_device_authorization'));
 const tsnu=read('sql/tsnu-production-v1.sql');
 await db.exec(tsnu.slice(tsnu.indexOf('create table if not exists public.tsnu_units'),tsnu.indexOf('-- Older installations')));
 await db.exec("alter table tsnu_shift_sessions add close_source text,add recovered_at timestamptz,add recovery_reason text;");
 await db.exec(fn(tsnu,'public','require_current_tsnu_device'));
 await db.exec(read('sql/tsnu-expired-guard-close-v1.sql'));await db.exec(read('sql/tsnu-session-recovery-v3.sql'));
 await db.exec(read('sql/named-auditors-v1.sql'));await db.exec(read('sql/auditor-resume-inactive-v1.sql'));await db.exec(read('sql/auditor-access-lifecycle-v2.sql'));
 await db.exec(read('sql/device-authorization-audit.sql'));
 const access=read('sql/access-attempt-limits.sql');
 await db.exec(access.slice(access.indexOf('create table if not exists app_private.access_attempt_limits'),access.indexOf('-- Preserve the existing')));
 for(const [schema,name]of[['public','get_access_attempt_status'],['app_private','check_access_attempt'],['public','activate_device']])await db.exec(fn(access,schema,name));
 const operability=read('sql/unit-operability-v1.sql');
 await db.exec(operability.slice(operability.indexOf('create table if not exists public.fleet_vehicle_registry'),operability.indexOf('create or replace function app_private.require_operability_unit')));
 await db.exec(fn(operability,'app_private','require_operability_unit'));
 await db.exec("update app_security_config set authorization_version=1,enforcement_enabled=true,activation_code_hash='876543210';insert into tsnu_units values('Lot A','Olot','T100',true);insert into tsnu_unit_assignments(lot,zone,unit,warehouse_id) values('Lot A','Olot','T100','olot-c');");
 await actor(phone);await authorize();await scalar('select leave_mobile_auditor()');await activate();
 await actor(other);await activate('X99','Lot B');
 const beforeInstall=await allData();
 // Fail closed on unexpected installed code, with rollback of receipt schema.
 const originalActivate=await scalar("select pg_get_functiondef('public.activate_device(text,text,text)'::regprocedure)");
 await db.exec("create or replace function public.activate_device(p_activation_code text,p_unit text,p_lot text) returns jsonb language sql security definer as $$select '{}'::jsonb$$;");
 await assert.rejects(db.exec(migration),/MOBILE_PROFILE_DEFINITION_REVIEW_REQUIRED/);await db.exec('rollback;');
 assert.equal(await scalar("select to_regclass('app_private.mobile_profile_transition_receipts')"),null);
 await db.exec(originalActivate);
 const installedFunctions=await scalar("select jsonb_object_agg(n.nspname||'.'||p.proname,pg_get_functiondef(p.oid)) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','app_private') and p.proname=any(array['authorize_mobile_auditor','activate_device','enable_mobile_auditor','revoke_mobile_auditor','revoke_mobile_auditor_checked','leave_mobile_auditor','start_tsnu_shift','recover_my_tsnu_session','revoke_authorized_device_for_admin','require_operability_unit'])");
 const readiness=(await db.exec(migration)).at(-1).rows[0];assert.deepEqual(Object.values(readiness),[true,true,true,true]);
 await db.exec(migration);assert.deepEqual(await allData(),beforeInstall);assert.deepEqual(await receiptRows(),[]);
 for(const [name,definition]of Object.entries(installedFunctions)){
  const bare=name.split('.')[1];const preserved=await scalar("select pg_get_functiondef(p.oid) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='app_private' and p.proname=$1",[`mobile_v1_${bare}`]);
  assert.equal(preserved.replace(`FUNCTION app_private.mobile_v1_${bare}(`,`FUNCTION ${name}(`),definition,'original installed implementation is verbatim');
 }
 console.log('PASS: guarded migration rollback, four readiness flags, install/reinstall zero data changes, original bodies preserved.');

 await actor(phone);let s=await state();assert.equal(s.role,'unit');assert.equal(s.unit.unit,'G216');assert.equal(s.auditor.active,false);assert.equal(s.can_switch_to_auditor,true);
 assert.equal(s.unit.authorized_current,true);assert.ok(!JSON.stringify(s).includes('OwnerTest1'));assert.ok(!JSON.stringify(s).includes('last_seen'));
 const snap=s.snapshot;await db.query('update device_authorizations set last_seen_at=clock_timestamp() where user_id=$1',[phone]);assert.deepEqual((await state()).snapshot,snap);
 await rejectUnchanged(()=>authorize('OwnerTest1','Marc Example','Lot A','Olot','olot-c',true),/MOBILE_UNIT_PROFILE_ACTIVE/);
 await actor(owner);await rejectUnchanged(()=>scalar('select enable_mobile_auditor($1)',[phone]),/OTHER_ROLE_ACTIVE/);
 await actor(phone);
 for(let n=0;n<3;n++){
  const before=await allData();assert.equal((await change(id(10),snap,'bad-code')).error,'INVALID_AUDITOR_AUTHORIZATION');
  const after=await allData();for(const t of tables)if(t!=='auditor_access_attempts')assert.deepEqual(after[t],before[t],`${t} untouched by failed code`);
 }
 assert.equal((await change(id(10),snap)).error,'AUDITOR_ACCESS_LOCKED');assert.deepEqual(await receiptRows(),[]);
 await db.query('delete from auditor_access_attempts where user_id=$1',[phone]);
 await rejectUnchanged(()=>change(id(10),{...snap,user_id:other}),/MOBILE_PROFILE_CHANGED/);
 // A valid but wrong-zone code is still a committed failed attempt, not a grant.
 assert.equal((await change(id(10),snap,'FigTest1')).error,'INVALID_AUDITOR_AUTHORIZATION');
 await db.query('delete from auditor_access_attempts where user_id=$1',[phone]);
 await rejectUnchanged(()=>change(id(10),snap,'OwnerTest1','Marc Example','Lot B','Olot','olot-c'),/WAREHOUSE_MISMATCH/);
 console.log('PASS: self-only state, refresh-stable snapshot, old-client implicit switch blocked, wrong codes/rate limit commit without role changes.');

 // Pending work on the inactive SAME auditor assignment is recoverable intact.
 const p=await profile(),audit=id(100),materials=id(101);
 await db.query("insert into auditor_audit_drafts(id,user_id,profile_revision,full_name,lot,zone,warehouse_id,vehicle,checklist_type,catalog,answers,notes) values($1,$2,$3,'Marc Example','Lot A','Olot','olot-c','5132','BP','[{\"id\":\"old:bag\",\"label\":\"Keep old template\",\"section\":\"Front\"}]','{\"old:bag\":\"issue\"}','{\"old:bag\":\"Keep notes\"}')",[audit,phone,p.revision]);
 await db.query("insert into auditor_material_drafts(user_id,id,profile_revision,materials,edit_version) values($1,$2,$3,'{\"Gasas\":2}',7)",[phone,materials,p.revision]);
 const drafts=await rows('auditor_audit_drafts'),materialRows=await rows('auditor_material_drafts');
 await rejectUnchanged(()=>change(id(10),snap,'OwnerTest1','Different Name'),/AUDITOR_PENDING_WORK/);
 await db.query('update auditor_audit_drafts set profile_revision=99 where id=$1',[audit]);
 await rejectUnchanged(()=>change(id(10),snap),/AUDITOR_RECOVERY_SCOPE_MISMATCH/);
 await db.query('update auditor_audit_drafts set profile_revision=$1 where id=$2',[p.revision,audit]);
 // A late validation failure rolls back the temporary unit deactivation and
 // successful-authorize side effects, not only early preflight failures.
 await db.exec(`create function test_bad_transition_profile() returns trigger language plpgsql as $$begin
  if new.user_id='${phone}'::uuid and new.active then new.full_name:='Unexpected Name';end if;return new;end$$;
  create trigger test_bad_transition before update on auditor_devices for each row execute function test_bad_transition_profile();`);
 await rejectUnchanged(()=>change(id(10),snap),/MOBILE_PROFILE_CONFIRMATION_FAILED/);
 await db.exec('drop trigger test_bad_transition on auditor_devices;drop function test_bad_transition_profile();');
 const before=await allData(),result=await change(id(10),snap);assert.equal(result.verified,true);assert.equal(result.revision,p.revision);
 assert.equal((await state()).role,'auditor');assert.deepEqual(await rows('auditor_audit_drafts'),drafts);assert.deepEqual(await rows('auditor_material_drafts'),materialRows);
 assert.deepEqual((await rows('device_authorizations')).find(x=>x.user_id===phone),{...before.device_authorizations.find(x=>x.user_id===phone),active:false});
 const allowed=new Set(['device_authorizations','auditor_devices','auditor_access_history','device_authorization_audit','auditor_access_attempts','admin_access_sessions']);
 const after=await allData();for(const t of tables)if(!allowed.has(t))assert.deepEqual(after[t],before[t],`${t} unchanged by explicit switch`);
 assert.equal((await rows('device_authorization_audit')).at(-1).actor_role,'explicit_unit_to_auditor');assert.equal((await receiptRows()).length,1);assert.ok(!JSON.stringify(await receiptRows()).includes('OwnerTest1'));
 const afterSuccess=await allData(),receiptAfter=await receiptRows();assert.deepEqual(await change(id(10),snap),result);assert.deepEqual(await allData(),afterSuccess);assert.deepEqual(await receiptRows(),receiptAfter);
 await rejectUnchanged(()=>change(id(10),snap,'OwnerTest1','Changed Name'),/MOBILE_TRANSITION_REQUEST_REUSED/);
 await rejectUnchanged(()=>activate(),/MOBILE_AUDITOR_PROFILE_ACTIVE/);
 await rejectUnchanged(()=>scalar('select leave_mobile_auditor()'),/AUDITOR_PENDING_WORK/);
 console.log('PASS: explicit unit→same auditor preserves revision, old answers/notes/catalog/materials; lost-reply retry is idempotent and stores no code.');

 await actor(owner);await scalar('select revoke_mobile_auditor($1)',[phone]);await actor(phone);
 await rejectUnchanged(()=>change(id(10),snap),/MOBILE_PROFILE_CHANGED/);
 await rejectUnchanged(()=>activate(),/AUDITOR_PENDING_WORK/);
 await authorize();assert.equal((await profile()).revision,p.revision);
 await db.query('update auditor_audit_drafts set submitted_at=clock_timestamp() where id=$1',[audit]);
 await db.query("update auditor_material_drafts set materials='{}' where user_id=$1",[phone]);
 await scalar('select leave_mobile_auditor()');await activate();assert.equal((await state()).role,'unit');
 s=await state();await change(id(11),s.snapshot);assert.equal((await state()).role,'auditor');assert.equal((await profile()).revision,p.revision);
 await scalar('select leave_mobile_auditor()');await activate('T100');
 s=await state();const shift=id(200);await scalar('select start_tsnu_shift($1,clock_timestamp())',[shift]);assert.equal((await state()).pending.open_tsnu,1);
 await rejectUnchanged(()=>change(id(12),s.snapshot),/MOBILE_PROFILE_CHANGED/);
 await rejectUnchanged(async()=>change(id(12),(await state()).snapshot),/MOBILE_UNIT_WORK_PENDING/);
 await rejectUnchanged(()=>authorize('OwnerTest1','Marc Example','Lot A','Olot','olot-c',true),/MOBILE_UNIT_PROFILE_ACTIVE/);
 await db.query("update tsnu_shift_sessions set ended_at=clock_timestamp(),checklist_answers='{\"a\":\"ok\"}' where id=$1",[shift]);
 assert.equal((await state()).pending.unit_server_work,1);await rejectUnchanged(async()=>change(id(12),(await state()).snapshot),/MOBILE_UNIT_WORK_PENDING/);
 await db.query('update tsnu_shift_sessions set checklist_submitted_at=clock_timestamp() where id=$1',[shift]);
 s=await state();await change(id(12),s.snapshot);
 await rejectUnchanged(()=>scalar('select start_tsnu_shift($1,clock_timestamp())',[id(201)]),/MOBILE_AUDITOR_PROFILE_ACTIVE/);
 await rejectUnchanged(()=>scalar('select recover_my_tsnu_session($1,$2)',['123456',shift]),/MOBILE_AUDITOR_PROFILE_ACTIVE/);
 console.log('PASS: later revoke invalidates old receipt, round trip succeeds, pending/open TSNU blocks (never auto-closes), TSNU cannot start/recover as auditor.');

 await scalar('select leave_mobile_auditor()');await activate('G216');
 await db.query("insert into unit_operability_incidents(id,lot,zone,unit,vehicle,plate,reason,has_patient,started_at,started_by) values($1,'Lot A','Olot','G216','TEST1','TESTPLATE','material',false,clock_timestamp(),$2)",[id(300),phone]);
 assert.equal((await state()).pending.unit_server_work,1);await rejectUnchanged(async()=>change(id(13),(await state()).snapshot),/MOBILE_UNIT_WORK_PENDING/);
 await db.query('update unit_operability_incidents set ended_at=clock_timestamp() where id=$1',[id(300)]);
 s=await state();await db.query('update auditor_devices set updated_at=clock_timestamp() where user_id=$1',[phone]);await rejectUnchanged(()=>change(id(13),s.snapshot),/MOBILE_PROFILE_CHANGED/);
 s=await state();await activate();await rejectUnchanged(()=>change(id(13),s.snapshot),/MOBILE_PROFILE_CHANGED/);
 // No automatic cleanup of pre-existing conflicts during install or read.
 await db.query('update auditor_devices set active=true where user_id=$1',[phone]);const conflict=await allData();s=await state();assert.equal(s.role,'conflict');assert.equal(s.can_switch_to_auditor,false);
 await rejectUnchanged(()=>change(id(13),s.snapshot),/MOBILE_PROFILE_CONFLICT/);await db.exec(migration);assert.deepEqual(await allData(),conflict);
 await db.query('update auditor_devices set active=false where user_id=$1',[phone]);
 console.log('PASS: active inoperability and stale grant/revision block switch; legacy overlapping roles are reported, never silently revoked.');

 // All lots/zones use existing credential scope. Admin login does not itself
 // count as operational identity, and a new phone without a unit needs no switch.
 await actor(fresh);assert.equal((await state()).role,'none');await authorize('OtherTest1','Other Auditor','Lot B','Other zone','other-c');assert.equal((await profile()).lot,'Lot B');
 await scalar('select leave_mobile_auditor()');await activate('B100','Lot B');s=await state();await change(id(14),s.snapshot,'OtherTest1','Other Auditor','Lot B','Other zone','other-c');assert.equal((await state()).role,'auditor');
 await actor(supervisor);await rejectUnchanged(()=>scalar('select revoke_mobile_auditor($1)',[fresh]),/ZONE_ACCESS_DENIED/);
 await actor(logistics);await rejectUnchanged(()=>scalar('select enable_mobile_auditor($1)',[fresh]),/ROLE_ACCESS_DENIED/);
 await actor(owner);assert.equal((await state()).role,'none');await authorize('OwnerTest1','Owner Test');assert.equal((await state()).role,'auditor');
 await actor(phone);await db.exec('set role authenticated');await assert.rejects(db.query('select * from app_private.mobile_profile_transition_receipts'),/permission denied/);
 await assert.rejects(db.query("select app_private.mobile_v1_authorize_mobile_auditor('OwnerTest1','Marc Example','Lot A','Olot','olot-c',false)"),/permission denied/);await db.exec('reset role');
 const acl=await scalar("select bool_and(not has_function_privilege('authenticated',p.oid,'execute') and not has_function_privilege('anon',p.oid,'execute')) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='app_private' and p.proname like 'mobile_v1_%'");assert.equal(acl,true);
 await actor('');await assert.rejects(state(),/Authentication required/);await assert.rejects(change(id(15),{}),/Authentication required/);
 const final=await allData(),finalReceipts=await receiptRows();await db.exec(migration);assert.deepEqual(await allData(),final);assert.deepEqual(await receiptRows(),finalReceipts);
 console.log('PASS: multi-lot/zone scope, owner/supervisor/logistics boundaries, private implementation ACLs, authentication, reinstall after activity.');
 // New mobile auditor (no previous auditor row), and normal authorized TSNU
 // recovery remain available: wrapping must not disable legitimate workflows.
 await actor(other);s=await state();assert.equal(s.role,'unit');assert.equal(s.auditor,null);
 const newAuditor=await change(id(16),s.snapshot,'OtherTest1','New Other Auditor','Lot B','Other zone','other-c');
 assert.equal(newAuditor.revision,1);assert.equal(newAuditor.verified,true);
 await scalar('select leave_mobile_auditor()');await activate('T100','Lot A');
 const recoveryShift=id(202);await scalar('select start_tsnu_shift($1,clock_timestamp())',[recoveryShift]);
 const recovered=await scalar('select recover_my_tsnu_session($1,$2)',['123456',recoveryShift]);assert.equal(recovered.recovered,true);
 assert.equal((await state()).pending.open_tsnu,0);assert.equal((await state()).role,'unit');
 // Source guards must also refuse a reinstall after a later unrelated
 // migration replaced an entry point, rather than overwriting that new code.
 const wrapped=await scalar("select pg_get_functiondef('public.activate_device(text,text,text)'::regprocedure)");
 await db.exec(originalActivate);const dataBeforeDrift=await allData();
 await assert.rejects(db.exec(migration),/MOBILE_PROFILE_DEFINITION_REVIEW_REQUIRED/);await db.exec('rollback;');
 assert.deepEqual(await allData(),dataBeforeDrift);await db.exec(wrapped);
 console.log('PASS: late atomic rollback, brand-new auditor handoff, ordinary TSNU supervised recovery, later migration drift fails closed.');
 console.log('LIMIT: PGlite serializes statements; these tests prove transactional rollback/idempotence, not a real multi-connection load/concurrency benchmark.');
}catch(error){console.error(error.message,error.where||'',error.query||'');process.exitCode=1;}
finally{await db.close();}
