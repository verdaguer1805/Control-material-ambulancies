// Isolated PostgreSQL. Real repository functions; never production.
import {PGlite} from '../tmp/warehouse-db-test/node_modules/@electric-sql/pglite/dist/index.js';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {SL_ITEMS} from '../src/sl-checklist.mjs';
const db=new PGlite(),id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const sql=name=>readFileSync(new URL('../sql/'+name,import.meta.url),'utf8');
const scalar=async(q,args=[])=>Object.values((await db.query(q,args)).rows[0])[0];
const actor=n=>db.query("select set_config('test.uid',$1,false)",[id(n)]);
try{
 await db.exec(`create schema auth;create schema app_private;create schema extensions;create role anon;create role authenticated;
 create table auth.users(id uuid primary key);insert into auth.users select ('00000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid from generate_series(1,8)n;
 create function auth.uid() returns uuid language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
 create function extensions.crypt(text,text) returns text language sql as $$select $1$$;
 create table app_private.admin_access_codes(access_key text,role text,zone text,code_hash text,updated_at timestamptz);
 create table admin_access_sessions(user_id uuid,role text,zone text,expires_at timestamptz);
 create function admin_has_role(text[]) returns boolean language sql as $$select auth.uid()='${id(4)}'::uuid$$;
 create function admin_can_access_zone(text) returns boolean language sql as $$select auth.uid()='${id(4)}'::uuid and $1='Figueres'$$;
 create function admin_can_read_reports_zone(text) returns boolean language sql as $$select auth.uid() in ('${id(4)}'::uuid,'${id(5)}'::uuid) and $1='Figueres'$$;
 create table app_security_config(singleton boolean,authorization_version int);insert into app_security_config values(true,1);
 create table device_authorizations(user_id uuid primary key,unit text,lot text,active boolean,authorization_version int);
 insert into device_authorizations values('${id(1)}','SL51','Lot 5',true,1),('${id(2)}','G450','Lot 5',true,1),('${id(3)}','Material supervisor · Figueres','Lot 5',true,1);
 create table warehouses(id text primary key,lot text,zone text,name text,kind text);
 insert into warehouses values('w','Lot 5','Figueres','Central','central');
 create table unit_warehouse_assignments(unit text,warehouse_id text);insert into unit_warehouse_assignments values('SL51','w');
 create table tsnu_shift_sessions(user_id uuid,started_at timestamptz,ended_at timestamptz,close_source text);
 create table warehouse_inventory(warehouse_id text,material text,quantity int,pending_replenishment int,updated_at timestamptz);
 insert into warehouse_inventory values('w','Gasas',100,0,now());
 create table stock_movements(id bigint);
 `);
 await db.exec(sql('supervisor-vehicle-audits-v1.sql'));
 await db.exec(sql('named-auditors-v1.sql'));
 await db.exec(sql('bp-production-v1.sql'));
 await db.exec(sql('svb-variants-v1.sql'));
 await db.exec(sql('admin-reports-viewer-bp-v1.sql'));
 await db.exec(`insert into auditor_devices(user_id,full_name,lot,zone,warehouse_id,authorized_role) values('${id(6)}','Auditor Local','Lot 5','Figueres','w','owner');`);
 const migration=sql('sl-checklist-v1.sql');
 // Start an old SVB audit before the migration; preserve every answer and note.
 await actor(6);const oldCatalog=[{id:'old',label:'Anterior',section:'Zona'}];
 await scalar('select begin_mobile_auditor_audit($1,1,$2,$3,$4)',[id(99),'5439','SVB',JSON.stringify(oldCatalog)]);
 await scalar('select save_mobile_auditor_draft($1,1,1,$2,$3)',[id(99),JSON.stringify({old:'issue'}),JSON.stringify({old:'Nota anterior'})]);
 const before=await scalar('select to_jsonb(d) from auditor_audit_drafts d where id=$1',[id(99)]);
 const bpBefore=await scalar("select pg_get_functiondef('public.submit_bp_checklist(text,text,timestamptz,jsonb)'::regprocedure)");
 await db.exec(migration);await db.exec(migration);
 assert.deepEqual(await scalar('select to_jsonb(d) from auditor_audit_drafts d where id=$1',[id(99)]),before);
 assert.equal(await scalar("select pg_get_functiondef('public.submit_bp_checklist(text,text,timestamptz,jsonb)'::regprocedure)"),bpBefore);
 const guard=await scalar(`select jsonb_build_object('code',to_char(t,'DDMMYY'),'start',t at time zone 'Europe/Madrid') from
 (select date_trunc('day',now() at time zone 'Europe/Madrid')+interval '7 hours'-case when extract(hour from now() at time zone 'Europe/Madrid')<6 then interval '1 day' else interval '0 days' end t)x`);
 const items=SL_ITEMS.map((i,n)=>({...i,status:n?'ok':'issue',note:n?'':'Falta 1'}));
 const send=(n=100,p=items,code=guard.code,start=guard.start)=>scalar('select submit_sl_checklist($1,$2,$3,$4,$5,$6)',[id(n),code,'9999',start,'sl-material-v1',JSON.stringify(p)]);
 await actor(2);await assert.rejects(send(),/SL_UNIT_REQUIRED/);
 await actor(1);await assert.rejects(send(100,items.slice(1)),/INCOMPLETE_SL/);
 await assert.rejects(send(100,items.map((i,n)=>n?i:{...i,note:'x'.repeat(51)})),/INCOMPLETE_SL/);
 await assert.rejects(send(100,items.map((i,n)=>n?i:{...i,label:'Alterada'})),/INVALID_SL_CATALOG/);
 const received=await send();assert.equal(received.unit,'SL51');assert.equal(received.zone,'Figueres');assert.equal(received.items[0].note,'Falta 1');
 assert.deepEqual(await send(),received);assert.equal(await scalar('select count(*)::int from sl_checklist_submissions'),1);
 await assert.rejects(send(101),/ALREADY_SUBMITTED/);
 await assert.rejects(send(100,items.map((i,n)=>n?i:{...i,note:'Otra'})),/CONFLICT/);
 await db.exec("update device_authorizations set active=false where unit='SL51'");await assert.rejects(send(),/DEVICE_NOT_AUTHORIZED/);
 await db.exec("update device_authorizations set active=true where unit='SL51'");
 await assert.rejects(send(102,items,'010120','2020-01-01T06:00:00Z'),/EXPIRED/);
 await actor(5);const date=guard.start.slice(0,10);
 assert.equal((await scalar('select get_sl_checklists_report($1,$2,$3,$4)',['Lot 5','Figueres',date,date])).length,1);
 assert.deepEqual(await scalar('select get_sl_checklists_report($1,$2,$3,$4)',['Lot 7','Figueres',date,date]),[]);
 await assert.rejects(scalar('select get_sl_checklists_report($1,$2,$3,$4)',['Lot 5','Olot',date,date]),/ACCESS_DENIED/);
 await actor(1);await assert.rejects(scalar('select get_sl_checklists_report($1,$2,$3,$4)',['Lot 5','Figueres',date,date]),/ACCESS_DENIED/);
 await db.exec("update device_authorizations set authorization_version=0 where unit='SL51'");await assert.rejects(send(),/DEVICE_NOT_AUTHORIZED/);
 await db.exec("update device_authorizations set authorization_version=1 where unit='SL51'");
 for(const [n,lot,zone] of [[300,'Lot 7','Zona 7'],[301,'Lot 10','Zona 10']]){
  await db.query('update device_authorizations set lot=$1 where user_id=$2',[lot,id(1)]);
  await db.query('update warehouses set lot=$1,zone=$2 where id=$3',[lot,zone,'w']);
  const row=await send(n);assert.equal(row.lot,lot);assert.equal(row.zone,zone);assert.deepEqual(await send(n),row);
 }
 await db.exec("update device_authorizations set lot='Lot 5' where unit='SL51';update warehouses set lot='Lot 5',zone='Figueres' where id='w';");
 await actor(6);await scalar('select begin_mobile_auditor_audit($1,1,$2,$3,$4)',[id(200),'9999','Logística',JSON.stringify(SL_ITEMS)]);
 await scalar('select save_mobile_auditor_draft($1,1,1,$2,$3)',[id(200),JSON.stringify({[SL_ITEMS[0].id]:'issue'}),JSON.stringify({[SL_ITEMS[0].id]:'Falta 1'})]);
 const submitAudit=()=>scalar('select submit_mobile_auditor_audit($1,1,$2,$3,$4)',[id(200),'9999','Logística',JSON.stringify(items)]);
 assert.equal((await submitAudit()).checklist_type,'Logística');await submitAudit();
 assert.equal(await scalar('select count(*)::int from supervisor_vehicle_audits where id=$1',[id(200)]),1);
 // Original pending SVB audit still completes after the type extension.
 const oldItems=[{...oldCatalog[0],status:'issue',note:'Nota anterior'}];
 assert.equal((await scalar('select submit_mobile_auditor_audit($1,1,$2,$3,$4)',[id(99),'5439','SVB',JSON.stringify(oldItems)])).items[0].note,'Nota anterior');
 await actor(3);assert.equal((await scalar('select submit_vehicle_audit($1,$2,$3,$4)',[id(201),'9999','Logística',JSON.stringify(items)])).checklist_type,'Logística');
 assert.equal(await scalar('select quantity from warehouse_inventory'),100);assert.equal(await scalar('select count(*)::int from stock_movements'),0);
 assert.equal(await scalar("select has_table_privilege('authenticated','public.sl_checklist_submissions','select')"),false);
 console.log('PASS SL: real SQL migration twice; catalogue/50-char validation; stable retry; expiry; device permissions; report scopes; unit/supervisor/auditor; old audit preserved; no stock changes.');
}finally{await db.close();}
