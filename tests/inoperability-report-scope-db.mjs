import {PGlite} from '../tmp/warehouse-db-test/node_modules/@electric-sql/pglite/dist/index.js';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const db=new PGlite(),id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
try{
 await db.exec(`create schema auth;create schema app_private;create role anon;create role authenticated;
 create function auth.uid()returns uuid language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
 create table admin_access_sessions(user_id uuid primary key,role text,zone text,access_key text,expires_at timestamptz);
 create table app_private.admin_access_codes(access_key text primary key,role text);
 create table app_private.admin_lot_management(access_key text primary key,lot text);
 create table warehouses(lot text,zone text);
 create table unit_operability_incidents(id uuid primary key,lot text,zone text,unit text,started_at timestamptz,ended_at timestamptz,plate text,description text);
 insert into admin_access_sessions values('${id(1)}','owner',null,'owner',now()+interval '1 hour'),('${id(2)}','reports_viewer',null,'picornell',now()+interval '1 hour'),('${id(3)}','supervisor','Olot','olot',now()+interval '1 hour'),('${id(4)}','logistics',null,'log',now()+interval '1 hour');
 insert into app_private.admin_access_codes values('picornell','reports_viewer');
 insert into app_private.admin_lot_management values('picornell','Lot 5');
 insert into warehouses values('Lot 5','Olot'),('Lot 5','Girona'),('Lot 5','Figueres'),('Lot 5','Blanes');`);
 const q=async(sql,args=[])=>Object.values((await db.query(sql,args)).rows[0])[0];
 const actor=async n=>q("select set_config('test.uid',$1,false)",[n?id(n):'']);
 let n=100;
 for(const lot of ['Lot 5','Lot 7','Lot 10'])for(const zone of ['Olot','Girona','Figueres','Blanes'])
  await db.query('insert into unit_operability_incidents values($1,$2,$3,$4,$5,$6,$7,$8)',[id(n++),lot,zone,'G450','2026-12-07T08:12:34Z','2026-12-07T08:45:12Z','0879NLG','Historical snapshot']);
 const before=await q('select jsonb_agg(to_jsonb(r) order by id) from unit_operability_incidents r');
 const sql=readFileSync(new URL('../sql/inoperability-report-scope-v1.sql',import.meta.url),'utf8');await db.exec(sql);await db.exec(sql);
 const report=(lot='Lot 5',zone=null,offset=0)=>q('select get_unit_inoperability_report($1,$2,$3,$4,$5)',[lot,zone,'2026-12-06T23:00:00Z','2026-12-07T23:00:00Z',offset]);
 await actor(2);await db.exec('set role authenticated');
 assert.equal((await report()).length,4);assert.equal((await report('Lot 5','Olot')).length,1);
 for(const lot of ['Lot 7','Lot 10'])await assert.rejects(report(lot),/LOT_ACCESS_DENIED/);
 await assert.rejects(db.query('select * from unit_operability_incidents'),/permission denied/);
 await db.exec('reset role');await actor(3);
 assert.equal((await report('Lot 5','Olot')).length,1);
 for(const zone of [null,'','Girona','Figueres','Blanes'])await assert.rejects(report('Lot 5',zone),/ZONE_ACCESS_DENIED/);
 await assert.rejects(report('Lot 7','Olot'),/LOT_ACCESS_DENIED/);
 await db.exec("insert into warehouses values('Lot 7','Olot')");await assert.rejects(report('Lot 5','Olot'),/AMBIGUOUS/);
 await db.exec("alter table admin_access_sessions add column lot text;update admin_access_sessions set lot='Lot 5' where role='supervisor'");assert.equal((await report('Lot 5','Olot')).length,1);
 await actor(1);assert.equal((await report('Lot 10')).length,4);
 await assert.rejects(report('Lot 5',null,null),/INVALID_REPORT_RANGE/);
 for(const role of ['logistics','device','auditor']){
  await db.query('update admin_access_sessions set role=$1 where user_id=$2',[role,id(4)]);await actor(4);await assert.rejects(report(),/ADMIN_ROLE_ACCESS_DENIED/);
 }
 await actor(2);await db.exec("update admin_access_sessions set expires_at=now()-interval '1 second' where access_key='picornell'");await assert.rejects(report(),/ADMIN_ROLE_ACCESS_DENIED/);
 await db.exec("update admin_access_sessions set expires_at=now()+interval '1 hour' where access_key='picornell'");
 for(const lot of ['Lot 7','Lot 10']){
  await db.query("update app_private.admin_lot_management set lot=$1 where access_key='picornell'",[lot]);assert.equal((await report(lot)).length,4);await assert.rejects(report('Lot 5'),/LOT_ACCESS_DENIED/);
 }
 await actor(null);await assert.rejects(report(),/ADMIN_ROLE_ACCESS_DENIED/);
 await db.exec('set role anon');await assert.rejects(report(),/permission denied/);await db.exec('reset role');
 assert.deepEqual(await q('select jsonb_agg(to_jsonb(r) order by id) from unit_operability_incidents r'),before);
 console.log('PASS SQL: one-lot all-zone deputy; supervisor exact zone+lot; owner; legacy calls; expiry/anonymous/direct reads blocked; future lots scoped; replay safe; incidents/times unchanged.');
}finally{await db.close();}
