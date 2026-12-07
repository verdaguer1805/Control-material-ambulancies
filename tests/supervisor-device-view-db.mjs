// Isolated PostgreSQL. No production connection, no real codes.
import {PGlite} from '../tmp/warehouse-db-test/node_modules/@electric-sql/pglite/dist/index.js';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const db=new PGlite();
const sql=readFileSync(new URL('../sql/supervisor-device-readonly-v1.sql',import.meta.url),'utf8');
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const q=async(s,args=[])=>Object.values((await db.query(s,args)).rows[0])[0];
const list=()=>q('select public.list_active_devices_for_supervisor()');
try {
 await db.exec(`create schema auth;create role anon;create role authenticated;
 create function auth.uid() returns uuid language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
 create table admin_access_sessions(user_id uuid primary key,role text,zone text,expires_at timestamptz);
 create table warehouses(id text primary key,lot text,zone text);
 create table unit_warehouse_assignments(unit text,warehouse_id text);
 create table tsnu_unit_assignments(lot text,unit text,zone text);
 create table tsnu_units(lot text,unit text,zone text,active boolean);
 create table device_authorizations(user_id uuid,lot text,unit text,active boolean,authorization_version int,activated_at timestamptz,last_seen_at timestamptz);
 create table app_security_config(singleton boolean,authorization_version int);
 insert into app_security_config values(true,3);
 insert into admin_access_sessions values('${id(1)}','supervisor','Girona',now()+interval '1 hour');
 insert into warehouses values('g','Lot 5','Girona'),('o','Lot 5','Olot'),('7','Lot 7','Barcelona'),('10','Lot 10','Penedes');
 insert into unit_warehouse_assignments values('G1','g'),('G2','o'),('G7','7'),('G10','10'),('GOLD','g'),('GOFF','g');
 insert into tsnu_units values('Lot 5','T1','Girona',true),('Lot 5','T2','Olot',true),('Lot 5','CONFLICT','Girona',true);
 insert into tsnu_unit_assignments values('Lot 5','T1','Girona'),('Lot 5','CONFLICT','Olot');
 grant usage on schema public,auth to authenticated,anon;
 `);
 let n=10;
 for(const [lot,unit,active,version] of [['Lot 5','G1',true,3],['Lot 5','T1',true,3],['Lot 5','G2',true,3],['Lot 5','T2',true,3],['Lot 7','G7',true,3],['Lot 10','G10',true,3],['Lot 5','GOLD',true,2],['Lot 5','GOFF',false,3],['Lot 5','CONFLICT',true,3]])
  await db.query('insert into device_authorizations values($1,$2,$3,$4,$5,now(),now())',[id(n++),lot,unit,active,version]);
 const before=await q('select jsonb_agg(to_jsonb(d)) from device_authorizations d');
 await db.exec(sql);await db.exec(sql); // repeat is safe
 await q("select set_config('test.uid',$1,false)",[id(1)]);
 await db.exec('set role authenticated');
 assert.deepEqual((await list()).map(r=>r.unit),['G1','T1']);
 assert.deepEqual((await list()).map(r=>r.service),['TSU','TSNU']);
 await assert.rejects(db.query('select * from device_authorizations'),/permission denied/);
 await db.exec('reset role');
 for(const role of ['owner','logistics','reports_viewer']){
  await db.query('update admin_access_sessions set role=$1',[role]);
  await assert.rejects(list(),/ADMIN_ROLE_ACCESS_DENIED/);
 }
 await db.exec("update admin_access_sessions set role='supervisor',expires_at=now()-interval '1 second'");
 await assert.rejects(list(),/ADMIN_ROLE_ACCESS_DENIED/);
 await db.exec("update admin_access_sessions set expires_at=now()+interval '1 hour';insert into warehouses values('ambiguous','Lot 7','Girona')");
 await assert.rejects(list(),/SCOPE_AMBIGUOUS/);
 await db.exec("alter table admin_access_sessions add column lot text;update admin_access_sessions set lot='Lot 5'");
 assert.deepEqual((await list()).map(r=>r.unit),['G1','T1']);
 for(const [lot,zone,expected] of [['Lot 7','Barcelona','G7'],['Lot 10','Penedes','G10']]){
  await db.query('update admin_access_sessions set lot=$1,zone=$2',[lot,zone]);
  assert.deepEqual((await list()).map(r=>r.unit),[expected]);
 }
 await q("select set_config('test.uid','',false)");await assert.rejects(list(),/ADMIN_ROLE_ACCESS_DENIED/);
 assert.equal(await q("select has_function_privilege('anon','public.list_active_devices_for_supervisor()','execute')"),false);
 assert.deepEqual(await q('select jsonb_agg(to_jsonb(d)) from device_authorizations d'),before);
 console.log('PASS: active/current only, TSU+TSNU, own zone+lot, ambiguous scopes denied, expired/missing sessions denied, anonymous/direct reads denied, replay safe, device data unchanged.');
} finally {await db.close();}
