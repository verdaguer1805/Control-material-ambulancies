import {PGlite} from '../tmp/warehouse-db-test/node_modules/@electric-sql/pglite/dist/index.js';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const csv=read('tests/fixtures/admin-trace-production-definitions.csv').trim();
const diagnostic=JSON.parse(csv.slice(csv.indexOf('\n')+1).trim().slice(1,-1).replaceAll('""','"'));
const migration=read('sql/admin-identity-trace-v1.sql');
const db=new PGlite();
const uid='00000000-0000-4000-8000-000000000001';
const other='00000000-0000-4000-8000-000000000002';
const value=async(sql,params=[])=>Object.values((await db.query(sql,params)).rows[0])[0];
const row=async(sql,params=[])=> (await db.query(sql,params)).rows[0];
const table=async t=>value(`select coalesce(jsonb_agg(to_jsonb(x) order by to_jsonb(x)::text),'[]') from ${t} x`);
function fn(source,name){return source.match(new RegExp(`create or replace function public\\.${name}\\([\\s\\S]*?\\bas\\s+(\\$[A-Za-z_]*\\$)[\\s\\S]*?\\1;`,'i'))[0];}
async function actor(key){
 await db.query("select set_config('test.uid',$1,false)",[uid]);
 await db.exec(`delete from public.admin_access_sessions where user_id='${uid}'`);
 if(key)await db.query(`insert into public.admin_access_sessions(user_id,role,zone,access_key,expires_at,created_at)
 select $1,role,zone,access_key,now()+interval '1 hour',now() from app_private.admin_access_codes where access_key=$2`,[uid,key]);
}
const stock=async(role='owner',id=uid,wh='w5')=>row(`insert into public.stock_movements(warehouse_id,performed_role,actor_user_id,delta,material,movement_type)
 values($1,$2,$3,2,'Material de prueba','inventory_adjustment') returning *`,[wh,role,id]);
try{
 await db.exec(`create schema auth;create schema app_private;create role anon;create role authenticated;
 create function auth.uid() returns uuid language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;`);
 // Table metadata is from the read-only production diagnostic, not real data.
 const integer=new Set(['delta','previous_quantity','new_quantity','quantity','minimum_quantity','minimum_base_quantity','safety_percentage','pending_replenishment','unit_count','revision','authorization_version','profile_revision']);
 const bool=new Set(['active','unit_visible','devices','inventory','singleton','enforcement_enabled']);
 const json=new Set(['old_profile','new_profile','payload','receipt']);
 for(const [name,columns] of Object.entries(diagnostic.tables)){
  if(!['public.stock_movements','public.device_authorization_audit','public.auditor_access_history','public.consumption_corrections','public.tsnu_consumption_corrections','public.admin_access_sessions','app_private.admin_access_codes','app_private.warehouse_replenishment_requests','public.warehouses','public.warehouse_inventory','public.material_settings','public.material_scope_settings','public.unit_supervision_zones','public.unit_warehouse_assignments','public.expansion_warehouse_weights','public.expansion_material_baselines','app_private.admin_lot_management','public.app_security_config'].includes(name))continue;
  const defs=columns.map(c=>{
   let type=(c.endsWith('_user_id')||c==='user_id')?'uuid':c.endsWith('_at')?'timestamptz':integer.has(c)?'integer':bool.has(c)?'boolean':json.has(c)?'jsonb':'text';
   if(c==='id'&&['stock_movements','device_authorization_audit','auditor_access_history','consumption_corrections','tsnu_consumption_corrections'].some(t=>name==='public.'+t))type='bigint generated always as identity';
   if(c==='created_at')type+=' default now()';
   return `${c} ${type}`;
  });await db.exec(`create table ${name}(${defs.join(',')});`);
 }
 await db.exec(`create table app_private.admin_security(singleton boolean,admin_pin text,owner_code text,updated_at timestamptz);
 create table public.tsnu_units(lot text,zone text,unit text,active boolean);
 create table public.tsnu_unit_assignments(lot text,zone text,unit text,warehouse_id text,checklist_version text,updated_at timestamptz);
 insert into public.warehouses(id,lot,zone) values('w5','Lot 5','Olot'),('w7','Lot 7','Zone7');
 insert into public.warehouse_inventory(warehouse_id,material,quantity,minimum_quantity,minimum_base_quantity,safety_percentage) values('w5','Material de prueba',10,5,5,0);
 insert into app_private.admin_security values(true,'TEST-PIN','TEST-OWNER',now());
 insert into public.app_security_config(singleton,enforcement_enabled,authorization_version,activation_code_hash) values(true,true,17,'TEST-HASH');
 insert into app_private.admin_lot_management(access_key,lot,devices,inventory) values('picornell','Lot 5',true,true),('future7','Lot 7',true,true);`);
 for(const p of [...diagnostic.profiles,{key:'future7',role:'reports_viewer',zone:null}])await db.query('insert into app_private.admin_access_codes(access_key,role,zone,code_hash,updated_at) values($1,$2,$3,$4,now())',[p.key,p.role,p.zone,'SYNTHETIC:'+p.key]);
 for(const name of ['admin_has_role','admin_can_access_zone'])await db.exec(fn(read('supabase_admin_roles.sql'),name));
 for(const name of ['admin_managed_lot','admin_manages_warehouse'])await db.exec(fn(read('sql/picornell-lot5-management-v1.sql'),name));
 for(const f of diagnostic.functions)await db.exec(f.definition);
 await db.exec(`revoke all on function app_private.stamp_admin_movement_name() from public,anon,authenticated;
 create trigger stamp_admin_movement_name before insert on public.stock_movements for each row execute function app_private.stamp_admin_movement_name();
 revoke all on public.stock_movements,public.device_authorization_audit,public.auditor_access_history from public,anon,authenticated;
 grant usage on schema public,auth to authenticated;
 insert into public.stock_movements(performed_role,performed_name,delta) values('owner','Propietario',3);
 insert into public.device_authorization_audit(event_type,lot,unit,actor_user_id,target_user_id,actor_role) values('manual_revocation','Lot 5','G450','${other}','${other}','owner');`);
 await actor('zoraida');
 const codes=await table('app_private.admin_access_codes'),sessions=await table('public.admin_access_sessions');
 const oldStock=await table('public.stock_movements'),oldHistory=await table('public.device_authorization_audit');
 const rolesBefore=await value("select jsonb_agg(jsonb_build_object('oid',oid,'src',prosrc,'acl',proacl) order by oid) from pg_proc where oid in ('public.admin_has_role(text[])'::regprocedure,'public.admin_can_access_zone(text)'::regprocedure,'public.list_device_authorization_audit_for_admin()'::regprocedure,'public.set_inventory_minimums_optimistic(text,jsonb,jsonb)'::regprocedure)");
 const originalDisplay=diagnostic.functions.find(f=>f.signature==='current_admin_access()').definition;
 await db.exec(originalDisplay.replace("then 'Zoraida'","then 'Unexpected future display'"));
 await assert.rejects(db.exec(migration),/ADMIN_DISPLAY_DEFINITION_REVIEW_REQUIRED/);
 await db.exec('rollback');
 assert.equal(await value("select to_regclass('app_private.admin_profile_names')"),null);
 assert.deepEqual(await table('app_private.admin_access_codes'),codes);
 assert.deepEqual(await table('public.admin_access_sessions'),sessions);
 assert.deepEqual(await table('public.stock_movements'),oldStock);
 await db.exec(originalDisplay);
 await db.exec(migration);
 assert.deepEqual(await table('app_private.admin_access_codes'),codes);
 assert.deepEqual(await table('public.admin_access_sessions'),sessions);
 assert.deepEqual((await table('public.stock_movements')).map(({actor_identity,...r})=>r),oldStock);
 assert.deepEqual((await table('public.device_authorization_audit')).map(({actor_identity,...r})=>r),oldHistory);
 assert.equal(await value("select actor_identity from public.stock_movements limit 1"),null);
 const rolesAfter=await value("select jsonb_agg(jsonb_build_object('oid',oid,'src',prosrc,'acl',proacl) order by oid) from pg_proc where oid in ('public.admin_has_role(text[])'::regprocedure,'public.admin_can_access_zone(text)'::regprocedure,'public.list_device_authorization_audit_for_admin()'::regprocedure,'public.set_inventory_minimums_optimistic(text,jsonb,jsonb)'::regprocedure)");
 assert.deepEqual(rolesAfter,rolesBefore);
 for(const [key,name] of [['fran_suarez','Fran Suarez'],['zoraida','Zoraida'],['picornell','SOTS-CAP PICORNELL'],['owner','Propietario principal'],['logistics','Logística'],['olot','Supervisión Olot'],['girona','Supervisión Girona'],['blanes','Supervisión Blanes'],['figueres','Supervisión Figueres'],['future7','SOTS-CAP FUTURE7']]){
  await actor(key);const access=await value('select public.current_admin_access()');assert.equal(access.display_name,name);assert.equal(access.profile_key,key);
  const m=await stock(access.role,uid,key==='future7'?'w7':'w5');assert.equal(m.performed_name,name);assert.equal(m.actor_identity.profile_key,key);
  const a=await row(`insert into public.device_authorization_audit(event_type,lot,unit,target_user_id,actor_user_id,actor_role,actor_zone) values('manual_revocation',$1,'TEST',$2,$3,$4,$5) returning *`,[key==='future7'?'Lot 7':'Lot 5',other,uid,access.role,access.zone]);
  assert.equal(a.actor_identity.name,name);
 }
 await actor('fran_suarez');
 assert.equal((await stock('auditor')).actor_identity,null);
 assert.equal((await stock('owner',other)).actor_identity,null);
 const namedStock=await stock();const namedId=namedStock.id;
 await actor('zoraida');
 assert.equal(await value('select actor_identity->>\'name\' from public.stock_movements where id=$1',[namedId]),'Fran Suarez');
 for(const tableName of ['public.consumption_corrections','public.tsnu_consumption_corrections']){
  assert.equal(await value(`insert into ${tableName}(actor_user_id,actor_role) values('${uid}','owner') returning actor_identity->>'name'`),'Zoraida');
 }
 assert.equal(await value(`insert into app_private.warehouse_replenishment_requests(actor_user_id) values('${uid}') returning actor_identity->>'name'`),'Zoraida');
 assert.equal(await value(`insert into public.auditor_access_history(actor_user_id,action) values('${uid}','revoke') returning actor_identity->>'name'`),'Zoraida');
 assert.equal(await value(`insert into public.auditor_access_history(actor_user_id,action) values('${uid}','leave') returning actor_identity`),null);
 assert.equal(await value(`insert into public.device_authorization_audit(actor_user_id,actor_role) values('${uid}','device_activation') returning actor_identity`),null);
 await db.exec("update public.warehouse_inventory set minimum_quantity=7 where warehouse_id='w5'");
 let config=await table('app_private.admin_configuration_history');assert.equal(config.length,1);assert.equal(config[0].actor_identity.name,'Zoraida');assert.equal(config[0].before_values.minimum_quantity,5);assert.equal(config[0].after_values.minimum_quantity,7);
 await db.exec("update public.warehouse_inventory set quantity=999,updated_at=now() where warehouse_id='w5'");assert.equal((await table('app_private.admin_configuration_history')).length,1);
 await db.exec("update app_private.admin_access_codes set code_hash='NEW-SYNTHETIC-SECRET' where access_key='fran_suarez'");
 config=await table('app_private.admin_configuration_history');assert(!JSON.stringify(config).includes('NEW-SYNTHETIC-SECRET'));assert.equal(config.at(-1).after_values.credential_changed,true);
 const beforeRollback=config.length;await db.exec("begin; update public.warehouse_inventory set minimum_quantity=88 where warehouse_id='w5';rollback;");assert.equal((await table('app_private.admin_configuration_history')).length,beforeRollback);
 await actor('picornell');const limited=(await db.query('select * from public.list_device_authorization_audit_named_v1()')).rows;assert(limited.every(x=>x.lot==='Lot 5'));assert(limited.some(x=>x.actor_name==='Fran Suarez'));
 await actor('future7');assert((await db.query('select * from public.list_device_authorization_audit_named_v1()')).rows.every(x=>x.lot==='Lot 7'));
 for(const key of ['olot','logistics',null]){await actor(key);await assert.rejects(db.exec('select * from public.list_device_authorization_audit_named_v1()'),/ADMIN_ROLE_ACCESS_DENIED/);}
 await actor('fran_suarez');await db.exec("update public.admin_access_sessions set expires_at=now()-interval '1 minute' where user_id=auth.uid()");assert.equal((await stock()).actor_identity,null);
 await db.exec('set role authenticated');await assert.rejects(db.exec('select * from app_private.admin_configuration_history'),/permission denied/);await assert.rejects(db.exec("insert into public.device_authorization_audit(actor_role) values('owner')"),/permission denied/);await db.exec('reset role');
 // Repeat migration must be safe and preserve snapshots created above.
 const preserved=await table('public.stock_movements');await db.exec(migration);assert.deepEqual(await table('public.stock_movements'),preserved);
 console.log('PASS: all admin profiles; old rows; immutable snapshots; permissions and lot filters; no unit attribution; expired sessions; rollback; no secrets; no polling/stock logs; repeat migration.');
}catch(error){console.error({message:error.message,code:error.code,where:error.where,stack:error.code?undefined:error.stack});process.exitCode=1;}finally{await db.close();}
