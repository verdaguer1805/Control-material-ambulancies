// Isolated PostgreSQL regression. No network, credentials, live SQL or deployment.
import {PGlite} from '../tmp/warehouse-db-test/node_modules/@electric-sql/pglite/dist/index.js';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
let db;
const read=file=>readFileSync(new URL(`../${file}`,import.meta.url),'utf8');
const scalar=async(sql,args=[])=>Object.values((await db.query(sql,args)).rows[0])[0];
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const actor=uid=>scalar("select set_config('test.uid',$1,false)",[uid||'']);
const owner=id(1),logistics=id(2),olot=id(3),figueres=id(4),girona=id(5),blanes=id(6),viewer=id(7),expired=id(8),ordinary=id(9),future=id(10);
const sessionRows=[[owner,'owner',null],[logistics,'logistics',null],[olot,'supervisor','Olot'],[figueres,'supervisor','Figueres'],[girona,'supervisor','Girona'],[blanes,'supervisor','Blanes'],[viewer,'reports_viewer',null],[expired,'supervisor','Olot'],[future,'supervisor','Future zone']];
const rootSql=read('supabase_admin_roles.sql');
function installedFunction(source,name){const match=source.match(new RegExp(`create or replace function public\\.${name}\\([\\s\\S]*?\\bas\\s+(\\$[A-Za-z_]*\\$)[\\s\\S]*?\\1;`,'i'));assert.ok(match,`${name} source found`);return match[0];}
const signatures=['set_inventory_minimums_optimistic(text,jsonb,jsonb)','set_safety_percentages_optimistic(text,jsonb,jsonb)','set_inventory_safety_percentages(text,jsonb)','set_expansion_safety_percentages(text,jsonb)'];
const source=signature=>scalar('select prosrc from pg_proc where oid=$1::regprocedure',[`public.${signature}`]);
const rows=()=>db.query('select * from warehouse_inventory order by warehouse_id,material').then(result=>result.rows);
const quantities=()=>db.query('select warehouse_id,material,quantity from warehouse_inventory order by warehouse_id,material').then(result=>result.rows);
const protectedData=()=>db.query('select * from protected_work order by id').then(result=>result.rows);
const minimum=(warehouse,items,expected)=>scalar('select set_inventory_minimums_optimistic($1,$2::jsonb,$3::jsonb)',[warehouse,JSON.stringify(items),JSON.stringify(expected)]);
const safety=(warehouse,items,expected)=>scalar('select set_safety_percentages_optimistic($1,$2::jsonb,$3::jsonb)',[warehouse,JSON.stringify(items),JSON.stringify(expected)]);
const item=(warehouse,material='Gasas')=>db.query('select * from warehouse_inventory where warehouse_id=$1 and material=$2',[warehouse,material]).then(result=>result.rows[0]);
for(const variant of ['repository','installed-diagnostic']){
 db=new PGlite();
 console.log(`\nFixture: ${variant}`);
try{
 await db.exec(`create schema auth;create role anon;create role authenticated;
 create function auth.uid() returns uuid language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
 create table admin_access_sessions(user_id uuid primary key,role text,zone text,expires_at timestamptz,created_at timestamptz default now(),access_key text);
 create table warehouses(id text primary key,lot text,zone text,kind text);
 create table warehouse_inventory(warehouse_id text references warehouses,material text,quantity int not null,
 minimum_quantity int not null,minimum_base_quantity int not null default 0,safety_percentage int not null default 30,
 updated_at timestamptz default now(),primary key(warehouse_id,material));
 create table expansion_warehouse_weights(warehouse_id text primary key references warehouses,unit_count int not null);
 create table expansion_material_baselines(material text primary key,minimum_quantity int not null);
 create table protected_work(id text primary key,payload jsonb);
 insert into protected_work values('checklists','{"answers":"keep"}'),('stock_movements','{"history":"keep"}'),('devices','{"permission":"keep"}'),('audit_drafts','{"pending":"keep"}');
 insert into warehouses values
 ('lot5_olot_central','Lot 5 · Girona - Alt Maresme','Olot','central'),
 ('lot5_olot_camprodon','Lot 5 · Girona - Alt Maresme','Olot','subwarehouse'),
 ('lot5_olot_campdevanol','Lot 5 · Girona - Alt Maresme','Olot','subwarehouse'),
 ('lot5_olot_banyoles','Lot 5 · Girona - Alt Maresme','Olot','subwarehouse'),
 ('future_sub','Lot Future','Future zone','subwarehouse');
 insert into expansion_material_baselines values('Gasas',2),('Empapador',3);`);
 for(const [uid,role,zone] of sessionRows)await db.query("insert into admin_access_sessions(user_id,role,zone,expires_at) values($1,$2,$3,now()+interval '12 hours')",[uid,role,zone]);
 await db.query("update admin_access_sessions set expires_at=now()-interval '1 second' where user_id=$1",[expired]);
 for(const zone of ['Figueres','Girona','Blanes']){
  const name=zone.toLowerCase();
  await db.query("insert into warehouses values($1,'Lot 5 · Girona - Alt Maresme',$3,'central'),($2,'Lot 5 · Girona - Alt Maresme',$3,'subwarehouse')",[`lot5_${name}_central`,`lot5_${name}_sub`,zone]);
  await db.query('insert into expansion_warehouse_weights values($1,3),($2,2)',[`lot5_${name}_central`,`lot5_${name}_sub`]);
 }
 await db.exec("insert into warehouse_inventory(warehouse_id,material,quantity,minimum_quantity) select w.id,m.material,42,5 from warehouses w cross join expansion_material_baselines m;");
 for(const name of ['admin_has_role','admin_can_access_zone','require_admin_warehouse'])await db.exec(installedFunction(rootSql,name));
 await db.exec(read('supabase_inventory_central_safety.sql'));
 await db.exec(read('sql/warehouse-expansion-functions.sql'));
 await db.exec(read('sql/optimistic-inventory-locking-v1.sql'));
 await db.exec(read('supabase_inventory_minimums_bulk.sql'));
 const installedFixture=read('tests/fixtures/supervisor-minimums-installed.sql');
 assert.equal([...installedFixture.matchAll(/CREATE OR REPLACE FUNCTION public\./g)].length,6,'fixture contains the six actual diagnostic definitions');
 const installedCrlf=installedFixture.replace(/\r\n/g,'\n').replaceAll('\n','\r\n');
 if(variant==='installed-diagnostic'){
  // The supplied pg_get_functiondef JSON has CRLF inside all six bodies. The
  // readable fixture normalizes line endings; restore CRLF before installation.
  await db.exec(installedCrlf);
  for(const signature of ['admin_has_role(text[])','require_admin_warehouse(text)',...signatures]){
   const definition=installedFunction(installedCrlf,signature.split('(')[0]);
   const exactBody=definition.match(/AS \$function\$([\s\S]*?)\$function\$;/)?.[1];
   assert.ok(exactBody?.includes('\r\n'),`${signature}: original CRLF body restored`);
   assert.equal(await source(signature),exactBody,`${signature}: stored source is byte-for-byte diagnostic fixture body`);
  }
 }
 const originals=Object.fromEntries(await Promise.all(signatures.map(async signature=>[signature,await source(signature)])));
 const authBefore=await source('require_admin_warehouse(text)'),rolesBefore=await source('admin_has_role(text[])'),zonesBefore=await source('admin_can_access_zone(text)');
 const quantityRpcBefore=await source('set_inventory_quantities_optimistic(text,jsonb,jsonb)'),legacyMinimumBefore=await source('set_inventory_minimums(text,jsonb)');
 const formulasBefore=[await source('recalculate_olot_central_minimum(text)'),await source('recalculate_expansion_central(text,text)')];
 const inventoryBefore=await rows(),workBefore=await protectedData(),sessionsBefore=(await db.query('select * from admin_access_sessions order by user_id')).rows;
 const migration=read('sql/supervisor-minimums-v1.sql');
 const currentPattern=migration.match(/old_guard:=\$pattern\$(.*?)\$pattern\$;/s)?.[1];assert.ok(currentPattern);
 const oldPattern=currentPattern.replace(String.raw`\)\s*then`,String.raw`\)\s+then`);assert.notEqual(oldPattern,currentPattern,'regression must reproduce the original required whitespace');
 for(const signature of signatures.slice(0,2)){
  const oldMatches=await scalar("select count(*)::int from regexp_matches(pg_get_functiondef($1::regprocedure),$2,'gi')",[`public.${signature}`,oldPattern]);
  assert.equal(oldMatches,variant==='installed-diagnostic'?0:1,`${signature}: exact server compact guard is rejected by old pattern`);
  assert.equal(await scalar("select count(*)::int from regexp_matches(pg_get_functiondef($1::regprocedure),$2,'gi')",[`public.${signature}`,currentPattern]),1);
 }
 if(variant==='installed-diagnostic'){
  const oldMigration=migration.replace(currentPattern,oldPattern);
  await assert.rejects(db.exec(oldMigration),/MINIMUM_RPC_DEFINITION_REVIEW_REQUIRED: public\.set_inventory_minimums_optimistic/);await db.exec('rollback;');
  assert.equal(await scalar("select to_regprocedure('public.require_admin_minimum_warehouse(text)') is null"),true,'failed old migration rolls back its helper');
  assert.deepEqual(await rows(),inventoryBefore);assert.deepEqual(await protectedData(),workBefore);
  for(const signature of signatures)assert.equal(await source(signature),originals[signature]);
  console.log('PASS: exact six diagnostic definitions loaded; old pattern fails both compact optimistic guards; old migration reproduces user error and rolls back without writes.');
 }
 const installation=await db.exec(migration);
 const ready=installation.at(-1)?.rows?.[0];assert.ok(ready);assert.equal(Object.keys(ready).length,4);assert.ok(Object.values(ready).every(value=>value===true),'all four migration readiness flags are true');
 const patched=Object.fromEntries(await Promise.all(signatures.map(async signature=>[signature,await source(signature)])));
 await db.exec(migration);
 assert.deepEqual(await rows(),inventoryBefore);assert.deepEqual(await protectedData(),workBefore);
 assert.deepEqual((await db.query('select * from admin_access_sessions order by user_id')).rows,sessionsBefore);
 for(const signature of signatures){
  assert.equal(await source(signature),patched[signature]);
  const normalized=patched[signature].replace(/if not public\.admin_has_role\(array\['owner','logistics','supervisor'\]\) then\s+raise exception 'ADMIN_ROLE_ACCESS_DENIED';\s+end if;\s+perform public\.require_admin_minimum_warehouse\(p_warehouse_id\); \/\* supervisor_minimums_v1 \*\//,'ROLE_GUARD');
  const original=originals[signature].replace(new RegExp(currentPattern,'i'),'ROLE_GUARD');
  assert.equal(normalized,original,`only role guard changed: ${signature}`);
 }
 assert.equal(await source('require_admin_warehouse(text)'),authBefore);assert.equal(await source('admin_has_role(text[])'),rolesBefore);assert.equal(await source('admin_can_access_zone(text)'),zonesBefore);
 assert.equal(await source('set_inventory_quantities_optimistic(text,jsonb,jsonb)'),quantityRpcBefore);assert.equal(await source('set_inventory_minimums(text,jsonb)'),legacyMinimumBefore);
 assert.deepEqual([await source('recalculate_olot_central_minimum(text)'),await source('recalculate_expansion_central(text,text)')],formulasBefore);
 assert.equal(await scalar("select has_function_privilege('authenticated','public.require_admin_minimum_warehouse(text)','execute')"),false);
 console.log('PASS: twice idempotent, zero stock/minimum/session/work changes; only four role guards changed; formulas/global auth unchanged.');

 const originalQuantities=await quantities();
 for(const [uid,warehouse] of [[olot,'lot5_olot_camprodon'],[figueres,'lot5_figueres_sub'],[girona,'lot5_girona_sub'],[blanes,'lot5_blanes_sub'],[future,'future_sub']]){
  await actor(uid);assert.equal(await minimum(warehouse,{Gasas:7},{Gasas:5}),1);
  assert.equal((await item(warehouse)).minimum_quantity,7);
  const before=await rows();await assert.rejects(minimum(warehouse,{Gasas:9},{Gasas:5}),/INVENTORY_CONFLICT/);assert.deepEqual(await rows(),before);
 }
 await actor(olot);
 let central=await item('lot5_olot_central');assert.equal(central.minimum_base_quantity,38);assert.equal(central.minimum_quantity,50);
 assert.equal(await safety('lot5_olot_central',{Gasas:50},{Gasas:30}),1);
 assert.equal((await item('lot5_olot_central')).minimum_quantity,57);
 for(const [uid,zone] of [[figueres,'figueres'],[girona,'girona'],[blanes,'blanes']]){
  await actor(uid);assert.equal(await safety(`lot5_${zone}_central`,{Gasas:50},{Gasas:30}),1);
  central=await item(`lot5_${zone}_central`);assert.equal(central.minimum_base_quantity,13);assert.equal(central.minimum_quantity,20);
 }
 assert.deepEqual(await quantities(),originalQuantities);assert.deepEqual(await protectedData(),workBefore);
 console.log('PASS: supervisors in all configured zones + synthetic future lot edit only minima; central derived formulas retained; stock/work unchanged.');

 for(const uid of [viewer,expired,ordinary,null]){
  await actor(uid);const before=await rows();
  await assert.rejects(minimum('lot5_olot_camprodon',{Gasas:8},{Gasas:7}),/ADMIN_ROLE_ACCESS_DENIED|ADMIN_ACCESS_REQUIRED/);
  await assert.rejects(safety('lot5_olot_central',{Gasas:60},{Gasas:50}),/ADMIN_ROLE_ACCESS_DENIED|ADMIN_ACCESS_REQUIRED/);
  assert.deepEqual(await rows(),before);
 }
 await actor(olot);const unchanged=await rows();
 await assert.rejects(minimum('lot5_figueres_sub',{Gasas:8},{Gasas:7}),/ADMIN_ZONE_ACCESS_DENIED/);
 await assert.rejects(safety('lot5_figueres_central',{Gasas:60},{Gasas:50}),/ADMIN_ZONE_ACCESS_DENIED/);
 await assert.rejects(scalar('select set_expansion_safety_percentages($1,$2::jsonb)',['lot5_figueres_central','{"Gasas":60}']),/ADMIN_ZONE_ACCESS_DENIED/);
 await actor(figueres);await assert.rejects(scalar('select set_inventory_safety_percentages($1,$2::jsonb)',['lot5_olot_central','{"Gasas":60}']),/ADMIN_ZONE_ACCESS_DENIED/);
 assert.deepEqual(await rows(),unchanged);
 console.log('PASS: other zones, expired sessions, viewers, units and unauthenticated callers denied including both inner central RPCs.');

 await actor(figueres);await db.exec('set role authenticated;');
 try{
  assert.equal(await minimum('lot5_figueres_sub',{Empapador:6},{Empapador:5}),1);
  await assert.rejects(minimum('lot5_olot_camprodon',{Gasas:8},{Gasas:7}),/ADMIN_ZONE_ACCESS_DENIED/);
  await assert.rejects(scalar("select require_admin_minimum_warehouse('lot5_figueres_sub')"),/permission denied for function/);
 }finally{await db.exec('reset role;');}
 await db.exec('set role anon;');
 try{await assert.rejects(minimum('lot5_figueres_sub',{Gasas:8},{Gasas:7}),/permission denied for function/);}
 finally{await db.exec('reset role;');}
 console.log('PASS: actual authenticated role can call scoped RPC but not private helper; anon cannot execute RPC.');

 await actor(figueres);
 await db.exec("insert into warehouses values('invalid_lot_fig',null,'Figueres','subwarehouse');");
 await assert.rejects(minimum('lot5_figueres_sub',{Gasas:8},{Gasas:7}),/ADMIN_MINIMUM_SCOPE_AMBIGUOUS/);
 await db.exec("update warehouses set lot='' where id='invalid_lot_fig';");
 await assert.rejects(minimum('lot5_figueres_sub',{Gasas:8},{Gasas:7}),/ADMIN_MINIMUM_SCOPE_AMBIGUOUS/);
 await db.exec("delete from warehouses where id='invalid_lot_fig';");

 await actor(olot);
 for(const [items,expected,error] of [[{Gasas:-1},{Gasas:7},/INVALID_MINIMUM/],[{Gasas:8},{},/INVALID_EXPECTED_INVENTORY/],[{Gasas:8,Missing:1},{Gasas:7,Missing:0},/INVENTORY_ITEM_NOT_FOUND/]]){
  const before=await rows();await assert.rejects(minimum('lot5_olot_camprodon',items,expected),error);assert.deepEqual(await rows(),before);
 }
 await assert.rejects(safety('lot5_olot_central',{Gasas:201},{Gasas:50}),/INVALID_SAFETY_PERCENTAGE/);
 await assert.rejects(safety('lot5_olot_central',{Gasas:60},{Gasas:30}),/INVENTORY_CONFLICT/);
 await assert.rejects(scalar('select set_inventory_minimums($1,$2::jsonb)',['lot5_olot_camprodon','{"Gasas":9}']),/ADMIN_ROLE_ACCESS_DENIED/,'unrelated legacy minimum endpoint is not widened');
 console.log('PASS: optimistic conflicts, invalid values and missing items roll back atomically; unrelated legacy endpoint unchanged.');

 await db.exec("insert into warehouses values('lot_other_olot_sub','Lot Other','Olot','subwarehouse');insert into warehouse_inventory(warehouse_id,material,quantity,minimum_quantity) values('lot_other_olot_sub','Gasas',42,5);");
 const ambiguityBefore=await rows();
 for(const warehouse of ['lot5_olot_camprodon','lot_other_olot_sub'])await assert.rejects(minimum(warehouse,{Gasas:9},{Gasas:warehouse==='lot5_olot_camprodon'?7:5}),/ADMIN_MINIMUM_SCOPE_AMBIGUOUS/);
 await assert.rejects(safety('lot5_olot_central',{Gasas:60},{Gasas:50}),/ADMIN_MINIMUM_SCOPE_AMBIGUOUS/);
 await assert.rejects(scalar('select set_inventory_safety_percentages($1,$2::jsonb)',['lot5_olot_central','{"Gasas":60}']),/ADMIN_MINIMUM_SCOPE_AMBIGUOUS/);
 assert.deepEqual(await rows(),ambiguityBefore);
 await db.exec('alter table admin_access_sessions add column lot text;');
 await db.query('update admin_access_sessions set lot=$1 where user_id=$2',['Lot 5 · Girona - Alt Maresme',olot]);
 assert.equal(await minimum('lot5_olot_camprodon',{Gasas:8},{Gasas:7}),1);
 await assert.rejects(minimum('lot_other_olot_sub',{Gasas:9},{Gasas:5}),/ADMIN_MINIMUM_ACCESS_DENIED/);
 await db.query('update admin_access_sessions set lot=$1 where user_id=$2',['Lot Wrong',figueres]);
 await actor(figueres);
 await assert.rejects(safety('lot5_figueres_central',{Gasas:60},{Gasas:50}),/ADMIN_MINIMUM_ACCESS_DENIED/);
 await assert.rejects(scalar('select set_expansion_safety_percentages($1,$2::jsonb)',['lot5_figueres_central','{"Gasas":60}']),/ADMIN_MINIMUM_ACCESS_DENIED/);
 for(const uid of [owner,logistics]){await actor(uid);const previous=(await item('lot_other_olot_sub')).minimum_quantity;assert.equal(await minimum('lot_other_olot_sub',{Gasas:previous+1},{Gasas:previous}),1);}
 console.log('PASS: same-named zone in another lot fails closed for legacy supervisors; explicit lot works; owner/logistics retain existing scope.');

 const signature='public.set_expansion_safety_percentages(text,jsonb)';
 const enabledDefinition=await scalar('select pg_get_functiondef($1::regprocedure)',[signature]);
 const disabledDefinition=enabledDefinition.replace(' perform public.require_admin_minimum_warehouse(p_warehouse_id);',' -- perform public.require_admin_minimum_warehouse(p_warehouse_id);');
 assert.notEqual(disabledDefinition,enabledDefinition);await db.exec(disabledDefinition);
 await assert.rejects(db.exec(migration),/MINIMUM_RPC_SCOPE_REVIEW_REQUIRED/);await db.exec('rollback;');
 await db.exec(enabledDefinition);
 console.log('PASS: a marked but commented-out scope guard cannot pass migration reinstallation.');

 // Failed guarded patch must roll back all preceding function replacements.
 await db.exec(installedFunction(variant==='installed-diagnostic'?installedCrlf:read('sql/optimistic-inventory-locking-v1.sql'),'set_inventory_minimums_optimistic'));
 const restored=await source('set_inventory_minimums_optimistic(text,jsonb,jsonb)');
 await db.exec("create or replace function public.set_expansion_safety_percentages(p_warehouse_id text,p_items jsonb) returns integer language plpgsql security definer set search_path='' as $$begin return 0; end$$;");
 await assert.rejects(db.exec(migration),/MINIMUM_RPC_DEFINITION_REVIEW_REQUIRED/);await db.exec('rollback;');
 assert.equal(await source('set_inventory_minimums_optimistic(text,jsonb,jsonb)'),restored);
 assert.deepEqual(await protectedData(),workBefore);
 console.log('PASS: unexpected installed body aborts entire migration without partial permission changes.');
 console.log('LIMITS: embedded PostgreSQL, simulated auth.uid; real installed SQL bodies/auth guards used. No live schema verification, network, production RLS load test or deployment.');
}finally{await db.close();}
}
