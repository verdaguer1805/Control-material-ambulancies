// Isolated PostgreSQL engine: no network or production credentials.
import {PGlite} from '../tmp/warehouse-db-test/node_modules/@electric-sql/pglite/dist/index.js';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const db=new PGlite();
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const fn=(file,name)=>{
 const match=read(file).match(new RegExp(`create or replace function ${name.replaceAll('.','\\.')}\\([\\s\\S]*?\\bas\\s+(\\$[A-Za-z_]*\\$)[\\s\\S]*?\\1;`,'i'));
 assert.ok(match,`source ${name}`);return match[0];
};
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const lot='Lot 5 · Girona - Alt Maresme';
const q=async(sql,args=[])=>Object.values((await db.query(sql,args)).rows[0])[0];
const actor=n=>q("select set_config('test.uid',$1,false)",[n?id(n):'']);
const source=sig=>q('select pg_get_functiondef($1::regprocedure)',[sig]);
const rows=table=>db.query(`select * from ${table} order by 1`).then(r=>r.rows);
try{
 await db.exec(`create schema auth;create schema app_private;create role anon;create role authenticated;
 create function auth.uid() returns uuid language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
 create table app_private.admin_access_codes(access_key text primary key,role text,zone text,code_hash text,updated_at timestamptz default now());
 create table public.admin_access_sessions(user_id uuid primary key,role text,zone text,expires_at timestamptz,created_at timestamptz default now(),access_key text);
 insert into app_private.admin_access_codes(access_key,role,code_hash) values('picornell','reports_viewer','unchanged'),('other','reports_viewer','unchanged-other');
 insert into admin_access_sessions(user_id,role,zone,expires_at,access_key) values
 ('${id(1)}','reports_viewer',null,now()+interval '1 hour','picornell'),
 ('${id(2)}','owner',null,now()+interval '1 hour','owner'),
 ('${id(3)}','supervisor','Olot',now()+interval '1 hour','olot'),
 ('${id(4)}','reports_viewer',null,now()+interval '1 hour','other');
 create table public.warehouses(id text primary key,lot text,zone text,kind text,name text);
 create table public.warehouse_inventory(warehouse_id text references warehouses,material text,quantity int not null,minimum_quantity int not null default 0,minimum_base_quantity int not null default 0,safety_percentage int not null default 30,updated_at timestamptz default now(),primary key(warehouse_id,material));
 create table stock_movements(id bigint generated always as identity primary key,warehouse_id text references warehouses,material text,delta int,movement_type text,operation_id uuid,performed_role text,performed_zone text,performed_name text,previous_quantity int,new_quantity int,actor_user_id uuid,created_at timestamptz default now());
 create table unit_warehouse_assignments(unit text primary key,warehouse_id text references warehouses,created_at timestamptz default now());
 create table device_authorizations(user_id uuid primary key,lot text,unit text,active boolean,authorization_version int default 1,activated_at timestamptz default now(),last_seen_at timestamptz default now());
 create table app_security_config(singleton boolean primary key,authorization_version int);insert into app_security_config values(true,1);
 create table device_authorization_audit(id bigint generated always as identity primary key,event_type text,unit text,lot text,target_user_id uuid,actor_user_id uuid,actor_role text,actor_zone text,created_at timestamptz default now());
 create table auditor_devices(user_id uuid primary key,lot text,zone text,full_name text,warehouse_id text,active boolean,revision int,updated_at timestamptz default now());
 create table auditor_access_history(user_id uuid,actor_user_id uuid,action text,old_profile jsonb,new_profile jsonb,created_at timestamptz default now());
 create table auditor_audit_drafts(user_id uuid,submitted_at timestamptz,payload jsonb);
 create table auditor_material_drafts(user_id uuid,materials jsonb);
 create table tsnu_units(lot text,zone text,unit text,active boolean,primary key(lot,zone,unit));
 create table tsnu_unit_assignments(lot text,zone text,unit text,warehouse_id text,checklist_version text,updated_at timestamptz default now(),primary key(lot,unit),foreign key(lot,zone,unit) references tsnu_units);
 create table tsnu_shift_sessions(id uuid primary key,lot text,zone text,unit text,warehouse_id text,ended_at timestamptz,answers jsonb);
 create table fleet_vehicle_registry(lot text,vehicle text,plate text,reference_zone text,primary key(lot,vehicle));
 grant usage on schema public,auth to authenticated;grant execute on function auth.uid() to authenticated;
 `);
 for(const zone of ['Olot','Figueres','Girona','Blanes']){
  await db.query('insert into warehouses values($1,$2,$3,\'central\',$3),($4,$2,$3,\'subwarehouse\',$3)',[`lot5_${zone.toLowerCase()}_central`,lot,zone,`lot5_${zone.toLowerCase()}_sub`]);
 }
 await db.exec("insert into warehouses values('lot7_olot','Lot 7','Olot','central','Other'),('lot10_blanes','Lot 10','Blanes','central','Other');insert into warehouse_inventory(warehouse_id,material,quantity,minimum_quantity) select id,'Gasas',20,5 from warehouses;");
 for(const [unit,plate] of [['K1351','4698NLJ'],['K1358','3294NLL'],['K1359','3290NLL']]){
  await db.query("insert into tsnu_units values($1,'Girona',$2,true)",[lot,unit]);
  await db.query("insert into fleet_vehicle_registry values($1,$2,$3,'Girona')",[lot,unit,plate]);
 }
 await db.query("insert into tsnu_shift_sessions values($1,$2,'Girona','K1351','lot5_girona_central',now(),'{\"keep\":true}')",[id(90),lot]);
 for(const [n,l,z,w] of [[11,lot,'Olot','lot5_olot_central'],[12,'Lot 7','Olot','lot7_olot'],[13,'Lot 10','Blanes','lot10_blanes']]){
  await db.query("insert into device_authorizations(user_id,lot,unit,active) values($1,$2,$3,true)",[id(n),l,`G${n}`]);
  await db.query("insert into auditor_devices values($1,$2,$3,$4,$5,true,3,now())",[id(n+10),l,z,`Auditor ${n}`,w]);
  await db.query("insert into auditor_audit_drafts values($1,null,'{\"answers\":\"keep\"}');",[id(n+10)]);
 }
 for(const name of ['admin_has_role','admin_can_access_zone','require_admin_warehouse','receive_central_stock'])await db.exec(fn('supabase_admin_roles.sql','public.'+name));
 await db.exec(fn('sql/admin-zoraida-logistics-v1.sql','public.current_admin_access'));
 await db.exec(fn('sql/admin-zoraida-logistics-v1.sql','app_private.stamp_admin_movement_name'));
 await db.exec('create trigger stamp_admin_movement_name before insert on stock_movements for each row execute function app_private.stamp_admin_movement_name();');
 await db.exec(read('tests/fixtures/supervisor-minimums-installed.sql'));
 await db.exec(read('sql/supervisor-minimums-v1.sql'));
 await db.exec(read('sql/inventory-negative-stock-correction-v2.sql'));
 await db.exec(read('sql/central-receipt-traceability-v1.sql'));
 await db.exec(read('sql/warehouse-replenishment-v1.sql'));
 await db.exec(fn('supabase_recorded_stock_transfers.sql','public.transfer_stock_recorded'));
 // Match the compact live list definition, whose only differences are whitespace.
 await db.exec(fn('supabase_admin_roles.sql','public.list_authorized_devices_for_admin').replace("array['owner','logistics']","array['owner']"));
 await db.exec(fn('sql/device-authorization-audit.sql','public.list_device_authorization_audit_for_admin'));
 await db.exec(fn('sql/auditor-access-lifecycle-v2.sql','public.list_mobile_auditors'));
 for(const [name,args,signature,file] of [
  ['revoke_authorized_device_for_admin','p_user_id uuid','p_user_id','sql/device-authorization-audit.sql'],
  ['revoke_mobile_auditor','p_user_id uuid','p_user_id','sql/auditor-access-lifecycle-v2.sql'],
  ['revoke_mobile_auditor_checked','p_user_id uuid,p_expected_revision integer,p_expected_updated_at timestamptz','p_user_id,p_expected_revision,p_expected_updated_at','sql/auditor-access-lifecycle-v2.sql']]){
  await db.exec(fn(file,'public.'+name).replace('public.'+name+'(','app_private.mobile_v1_'+name+'('));
  await db.exec(`create function public.${name}(${args}) returns boolean language plpgsql security definer set search_path='' as $$begin -- MOBILE_PROFILE_SERIALIZED_V1
  if auth.uid() is null then raise exception 'Authentication required';end if;
  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text,894));return app_private.mobile_v1_${name}(${signature});end$$;
  revoke all on function app_private.mobile_v1_${name}(${args}) from public,anon,authenticated;`);
 }
 for(const table of ['warehouses','warehouse_inventory','stock_movements','unit_warehouse_assignments'])await db.exec(`alter table ${table} enable row level security;grant select on ${table} to authenticated;`);
 const protectedBefore=await rows('auditor_audit_drafts'),historyBefore=await rows('tsnu_shift_sessions'),stockBefore=await rows('warehouse_inventory'),codesBefore=await rows('app_private.admin_access_codes');
 const coreBefore=await source('public.admin_has_role(text[])'),zoneBefore=await source('public.admin_can_access_zone(text)'),wrapperBefore=await source('public.revoke_authorized_device_for_admin(uuid)'),quantitiesBefore=await source('public.set_inventory_quantities_optimistic(text,jsonb,jsonb)');
 const migration=read('sql/picornell-lot5-management-v1.sql');
 await db.exec(migration);await db.exec(migration);
 assert.deepEqual(await rows('warehouse_inventory'),stockBefore);assert.deepEqual(await rows('app_private.admin_access_codes'),codesBefore);
 assert.equal(await source('public.admin_has_role(text[])'),coreBefore);assert.equal(await source('public.admin_can_access_zone(text)'),zoneBefore);assert.equal(await source('public.revoke_authorized_device_for_admin(uuid)'),wrapperBefore);assert.equal(await source('public.set_inventory_quantities_optimistic(text,jsonb,jsonb)'),quantitiesBefore);
 console.log('PASS installation twice: no stock, code, session or mobile-work rewrite; core role and serialized wrappers unchanged');
 await actor(1);
 const access=await q('select current_admin_access()');assert.equal(access.role,'reports_viewer');assert.equal(access.management_lot,lot);assert.equal(access.can_manage_inventory,true);assert.equal(await q("select admin_has_role(array['owner'])"),false);
 const qty=(w,n,old)=>q('select set_inventory_quantities_optimistic($1,$2::jsonb,$3::jsonb)',[w,JSON.stringify({Gasas:n}),JSON.stringify({Gasas:old})]);
 for(const zone of ['olot','figueres','girona','blanes']){
  const w=`lot5_${zone}_central`;assert.equal(await qty(w,21,20),1);
  await assert.rejects(qty(w,22,20),/INVENTORY_CONFLICT/);
  assert.equal(await q('select set_inventory_minimums_optimistic($1,$2::jsonb,$3::jsonb)',[w,'{"Gasas":6}','{"Gasas":5}']),1);
 }
 assert.equal(await q("select bool_and(performed_name='SOTS-CAP PICORNELL') from stock_movements"),true);
 for(const w of ['lot7_olot','lot10_blanes','missing'])await assert.rejects(qty(w,0,20),/ADMIN_ZONE_ACCESS_DENIED/);
 await assert.rejects(qty('lot5_olot_central',-1,21),/INVALID_QUANTITY/);
 assert.deepEqual((await q('select list_authorized_devices_for_admin()')).map(r=>r.lot),[lot]);
 assert.deepEqual((await q('select list_mobile_auditors()')).map(r=>r.lot),[lot]);
 await assert.rejects(q('select revoke_authorized_device_for_admin($1)',[id(12)]),/ADMIN_ROLE_ACCESS_DENIED/);
 assert.equal(await q('select revoke_authorized_device_for_admin($1)',[id(11)]),true);
 assert.equal(await q('select active from device_authorizations where user_id=$1',[id(12)]),true);
 assert.equal((await db.query('select * from list_device_authorization_audit_for_admin()')).rows.length,1);
 const a=(await db.query('select * from auditor_devices where user_id=$1',[id(21)])).rows[0];
 await assert.rejects(q('select revoke_mobile_auditor_checked($1,$2,$3)',[a.user_id,2,a.updated_at]),/AUDITOR_ACCESS_CHANGED/);
 await assert.rejects(q('select revoke_mobile_auditor_checked($1,3,now())',[id(22)]),/ADMIN_ZONE_ACCESS_DENIED/);
 assert.equal(await q('select revoke_mobile_auditor_checked($1,$2,$3)',[a.user_id,3,a.updated_at]),true);
 assert.deepEqual(await rows('auditor_audit_drafts'),protectedBefore);
 console.log('PASS four zones, cross-lot write/read/revoke denial, inventory conflict, negative quantity, auditor revision guard and pending work retention');
 const replenishArgs=[id(80),lot,'Figueres',null,'lot5_figueres_central','{"Gasas":2}'];
 const replenish=()=>q('select confirm_warehouse_replenishment($1,$2,$3,$4,$5,$6::jsonb)',replenishArgs);
 const receipt=await replenish();assert.equal(receipt.request_id,id(80));assert.deepEqual(await replenish(),receipt);
 assert.equal(await q("select quantity from warehouse_inventory where warehouse_id='lot5_figueres_central'"),23);
 await assert.rejects(q('select confirm_warehouse_replenishment($1,$2,$3,$4,$5,$6::jsonb)',[id(81),'Lot 7','Olot',null,'lot7_olot','{"Gasas":2}']),/ADMIN_ROLE_ACCESS_DENIED/);
 await assert.rejects(q('select transfer_stock_recorded($1,$2,$3::jsonb)',['lot7_olot','lot5_olot_sub','{"Gasas":1}']),/ADMIN_ZONE_ACCESS_DENIED/);
 console.log('PASS replenishment same receipt on retry; cross-lot receipt/transfer denied');
 await db.exec('set role authenticated');
 assert.equal((await db.query('select * from warehouse_inventory')).rows.length,8);
 assert.equal(await qty('lot5_olot_central',22,21),1);
 await assert.rejects(db.exec("insert into app_private.admin_lot_management values('other','Lot 10',true,true,now())"),/permission denied/);
 await assert.rejects(db.exec("update warehouse_inventory set quantity=0"),/permission denied/);
 await db.exec('reset role');
 for(const n of [4,null]){await actor(n);await assert.rejects(qty('lot5_olot_central',0,22),/ADMIN_ZONE_ACCESS_DENIED/);await assert.rejects(q('select list_authorized_devices_for_admin()'),/ADMIN_ROLE_ACCESS_DENIED/);}
 await actor(1);await db.query("update admin_access_sessions set expires_at=now()-interval '1 second' where user_id=$1",[id(1)]);
 await assert.rejects(qty('lot5_olot_central',0,22),/ADMIN_ZONE_ACCESS_DENIED/);
 await actor(2);assert.equal(await qty('lot7_olot',21,20),1);
 await actor(3);assert.equal(await qty('lot5_olot_central',23,22),1);await assert.rejects(qty('lot5_figueres_central',0,21),/ADMIN_ZONE_ACCESS_DENIED/);
 console.log('PASS authenticated RLS, no private self-grant, no direct inventory writes, expiry, ordinary viewer, unauthenticated, existing owner/supervisor');
 const unitMigration=read('sql/tsnu-blanes-2026-12-07.sql');
 await db.exec(unitMigration);await db.exec(unitMigration);
 assert.equal(await q("select count(*)::int from tsnu_units where active and zone='Blanes'"),3);
 assert.equal(await q("select count(*)::int from tsnu_units where not active and zone='Girona'"),3);
 assert.equal(await q("select count(*)::int from tsnu_unit_assignments where warehouse_id='lot5_blanes_central' and checklist_version='tsnu-k-v3'"),3);
 assert.deepEqual(await rows('tsnu_shift_sessions'),historyBefore);
 // New activity arriving before Run aborts the unit migration, without closing it.
 await db.exec("update tsnu_unit_assignments set zone='Girona',warehouse_id='lot5_girona_central' where unit='K1351';");
 await assert.rejects(db.exec(unitMigration),/ASSIGNACIO_EXISTENT_NO_SHA_TOCAT_RES/);await db.exec('rollback');
 assert.deepEqual(await rows('tsnu_shift_sessions'),historyBefore);
 console.log('PASS Blanes migration idempotent, old rows/history preserved, changed assignment stops safely');
 await db.exec("update app_private.admin_lot_management set inventory=false where access_key='picornell';");
 const bundle=read('sql/picornell-and-blanes-2026-12-07.sql');
 await assert.rejects(db.exec(bundle),/ASSIGNACIO_EXISTENT_NO_SHA_TOCAT_RES/);await db.exec('rollback');
 assert.equal(await q("select inventory from app_private.admin_lot_management where access_key='picornell'"),false,'unit failure rolls back permission grant in same transaction');
 await db.exec("update tsnu_unit_assignments set zone='Blanes',warehouse_id='lot5_blanes_central' where unit='K1351';");
 const bundleResult=await db.exec(bundle);assert.ok(Object.values(bundleResult.at(-1).rows[0]).every(v=>v===true));
 await db.exec(bundle);assert.deepEqual(await rows('tsnu_shift_sessions'),historyBefore);
 console.log('PASS combined Run: all five ready flags true; atomic rollback and idempotent retry verified');
}catch(e){console.error(e.message,e.where||'');process.exitCode=1;}finally{await db.close();}
