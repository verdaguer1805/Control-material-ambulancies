// Isolated PostgreSQL. No credentials or production connections.
import {PGlite} from '../tmp/warehouse-db-test/node_modules/@electric-sql/pglite/dist/index.js';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const db=new PGlite(),uid='00000000-0000-4000-8000-000000000001';
try{
 await db.exec(`create role anon;create role authenticated;create schema auth;
 create table auth.users(id uuid primary key);insert into auth.users values('${uid}');
 create function auth.uid() returns uuid language sql as $$select current_setting('test.uid',true)::uuid$$;
 select set_config('test.uid','${uid}',false);
 create table public.app_security_config(singleton boolean,authorization_version int);insert into app_security_config values(true,1);
 create table public.device_authorizations(user_id uuid,unit text,lot text,active boolean,authorization_version int,last_seen_at timestamptz);
 insert into device_authorizations values('${uid}','GTEST','Lot 7',true,1,now());
 create table warehouses(id text,lot text,zone text);insert into warehouses values('w','Lot 7','Zona test');
 create table unit_warehouse_assignments(unit text,warehouse_id text);insert into unit_warehouse_assignments values('GTEST','w');
 create table public.tsnu_shift_sessions(id uuid primary key,user_id uuid,checklist_answers jsonb,checklist_submitted_at timestamptz);
 create function public.submit_tsnu_checklist(p_shift_id uuid,p_answers jsonb) returns jsonb language plpgsql as $$
 declare s public.tsnu_shift_sessions%rowtype;
 begin
 select * into s from public.tsnu_shift_sessions where id=p_shift_id for update;
 if s.user_id is distinct from auth.uid() then raise exception 'INVALID_OPEN_SHIFT'; end if;
 if p_answers->>'Gasas' not in ('ok','issue') then raise exception 'INCOMPLETE_CHECKLIST';end if;
 if s.checklist_answers is not null and s.checklist_answers<>p_answers then raise exception 'CHECKLIST_ALREADY_SUBMITTED';end if;
 update public.tsnu_shift_sessions set checklist_answers=p_answers,checklist_submitted_at=coalesce(checklist_submitted_at,now()) where id=p_shift_id returning * into s;
 return to_jsonb(s);end $$;
 create function public.get_tsnu_report_data(p_lot text,p_zone text,p_from date,p_to date) returns jsonb language plpgsql as $$
 begin if p_lot<>'Lot 7' then raise exception 'ADMIN_ZONE_ACCESS_DENIED';end if;
 return (select jsonb_agg(jsonb_build_object('id',s.id,'checklist_answers',s.checklist_answers)) from tsnu_shift_sessions s);end $$;
 `);
 const migration=readFileSync(new URL('../sql/checklist-observations-v1.sql',import.meta.url),'utf8');
 await db.exec(migration);await db.exec(migration);
 const id='00000000-0000-4000-8000-000000000002';await db.query('insert into tsnu_shift_sessions(id,user_id) values($1,$2)',[id,uid]);
 const send=(notes,answers={Gasas:'issue'})=>db.query('select submit_tsnu_checklist_with_notes($1,$2,$3) data',[id,JSON.stringify(answers),JSON.stringify(notes)]);
 await assert.rejects(send({Gasas:'x'.repeat(51)}),/INVALID_CHECKLIST_NOTES/);
 await assert.rejects(send({Other:'Falta'}),/INVALID_CHECKLIST_NOTES/);
 await assert.rejects(send({Gasas:'Falta'},{Gasas:'ok'}),/INVALID_CHECKLIST_NOTES/);
 assert.equal((await db.query('select checklist_answers from tsnu_shift_sessions')).rows[0].checklist_answers,null);
 await send({Gasas:'Faltan 2'});const before=(await db.query('select * from tsnu_shift_sessions')).rows;
 await send({Gasas:'Faltan 2'});assert.deepEqual((await db.query('select * from tsnu_shift_sessions')).rows,before);
 await assert.rejects(send({Gasas:'Otra nota'}),/CHECKLIST_ALREADY_SUBMITTED/);
 await db.query("select set_config('test.uid',$1,false)",['00000000-0000-4000-8000-000000000003']);
 await assert.rejects(send({Gasas:'Faltan 2'}),/INVALID_OPEN_SHIFT/);
 await db.query("select set_config('test.uid',$1,false)",[uid]);
 const report=(await db.query("select get_tsnu_report_data('Lot 7','Zona test',current_date,current_date) data")).rows[0].data;
 assert.equal(report[0].checklist_notes.Gasas,'Faltan 2');
 await assert.rejects(db.query("select get_tsnu_report_data('Otro lote','Zona test',current_date,current_date)"),/ADMIN_ZONE_ACCESS_DENIED/);
 // Real repository SVB submit function: JSON notes survive and retry keeps one checklist.
 await db.exec(readFileSync(new URL('../sql/svb-guard-window-v1.sql',import.meta.url),'utf8'));
 const guard=(await db.query(`select to_char(t,'DDMMYY') code,t at time zone 'Europe/Madrid' started from
 (select date_trunc('day',now() at time zone 'Europe/Madrid')+interval '7 hours'-
 case when extract(hour from now() at time zone 'Europe/Madrid')<6 then interval '1 day' else interval '0 days' end t) x`)).rows[0];
 const payload={left:{1:{Gasas:'issue'}},front:{},right:{},_notes:{'["left","1","Gasas"]':'Faltan 2'}};
 const svbSend=()=>db.query('select submit_svb_checklist($1,$2,$3,$4) data',[guard.code,'9999',guard.started,JSON.stringify(payload)]);
 const receipt=(await svbSend()).rows[0].data;assert.deepEqual(receipt.answers,payload);
 assert.equal((await svbSend()).rows[0].data.id,receipt.id);
 assert.equal((await db.query('select count(*)::int n from svb_checklist_submissions')).rows[0].n,1);
 await db.exec('update device_authorizations set active=false');await assert.rejects(svbSend(),/DEVICE_NOT_AUTHORIZED/);
 console.log('PASS: TSNU notes atomic save/retry/validation/ownership/report permissions; SVB real RPC JSON roundtrip, stable ID and authorization. No production used.');
}finally{await db.close();}
