// Isolated PostgreSQL fixtures. Never connects to Supabase.
import {PGlite} from '../tmp/warehouse-db-test/node_modules/@electric-sql/pglite/dist/index.js';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const db=new PGlite(),lot='Lot 5 · Girona - Alt Maresme';
const sql=readFileSync(new URL('../sql/retire-tsnu-lot5-2026-12-04.sql',import.meta.url),'utf8');
const tables=['tsnu_units','device_authorizations','tsnu_unit_assignments','tsnu_shift_sessions','tsnu_withdrawals'];
async function snapshot(names=tables){return Promise.all(names.map(async t=>(await db.query(`select to_jsonb(t) r from ${t} t order by to_jsonb(t)::text`)).rows));}
async function refuses(pattern){const before=await snapshot();await assert.rejects(db.exec(sql),pattern);await db.exec('rollback');assert.deepEqual(await snapshot(),before);}
try{
 await db.exec(`create table tsnu_units(lot text,zone text,unit text,active boolean,primary key(lot,zone,unit));
 create table device_authorizations(user_id text primary key,lot text,unit text,active boolean);
 create table tsnu_unit_assignments(lot text,zone text,unit text,warehouse_id text);
 create table tsnu_shift_sessions(lot text,zone text,unit text,ended_at timestamptz,checklist_answers jsonb,
 id text,user_id text,warehouse_id text,started_at timestamptz,checklist_submitted_at timestamptz,checklist_version text,
 close_source text,recovered_at timestamptz,recovery_reason text);
 create table tsnu_withdrawals(unit text,materials jsonb,shift_id text);`);
 for(const [i,unit] of ['T1737','T1739','T1742','T1743'].entries()) {
  await db.query('insert into tsnu_units values($1,$2,$3,true)',[lot,i===1?'Girona':'Olot',unit]);
  await db.query('insert into device_authorizations values($1,$2,$3,true)',[unit,lot,unit]);
  await db.query("insert into tsnu_unit_assignments values($1,'Olot',$2,'old-warehouse')",[lot,unit]);
  await db.query("insert into tsnu_shift_sessions(lot,zone,unit,ended_at,checklist_answers) values($1,'Olot',$2,now(),'{\"item\":\"ok\"}')",[lot,unit]);
  await db.query("insert into tsnu_withdrawals(unit,materials) values($1,'{\"gasas\":2}')",[unit]);
 }
 await db.exec("insert into tsnu_units values('Other lot','Olot','T1737',true); insert into device_authorizations values('other','Other lot','T1737',true);");
 await db.exec("update tsnu_units set unit='missing' where unit='T1742'");
 await refuses(/UNITAT_NO_TROBADA/);
 await db.exec("update tsnu_units set unit='T1742' where unit='missing'; update tsnu_shift_sessions set ended_at=null where unit='T1737'");
 await refuses(/GUARDIA_TSNU_OBERTA/);
 await db.exec("update tsnu_shift_sessions set ended_at=now() where unit='T1737'");
 // Only closure metadata may change on the two owner-approved old shifts.
 const verified=[
  ['e5af768f-379d-43b7-a163-2d93d36c6dc0','T1737','a81d422a','2026-09-22T04:07:39.8Z','2026-09-22T04:08:10.933155Z','TSNU-v1',23],
  ['0a49ad8c-6401-4ec6-a5cc-a556a0f2226e','T1739','e2b0143d','2026-12-02T09:23:48.1Z','2026-12-02T09:31:01.254262Z','tsnu-t-v3',27],
 ];
 for(const [id,unit,user,started,submitted,version,count] of verified) {
  await db.query('insert into device_authorizations values($1,$2,$3,false)',[user,lot,unit]);
  await db.query("insert into tsnu_shift_sessions(lot,zone,unit,ended_at,checklist_answers,id,user_id,warehouse_id,started_at,checklist_submitted_at,checklist_version) values($1,'Olot',$2,null,$3,$4,$5,'lot5_olot_central',$6,$7,$8)",
   [lot,unit,JSON.stringify(Object.fromEntries(Array.from({length:count},(_,i)=>['item'+i,'ok']))),id,user,started,submitted,version]);
 }
 await db.exec("update device_authorizations set active=true where user_id='a81d422a'");
 await refuses(/GUARDIA_TSNU_OBERTA/);
 await db.exec("update device_authorizations set active=false where user_id='a81d422a'; update tsnu_shift_sessions set checklist_answers=checklist_answers-'item0' where id='e5af768f-379d-43b7-a163-2d93d36c6dc0'");
 await refuses(/GUARDIA_TSNU_OBERTA/);
 await db.exec("update tsnu_shift_sessions set checklist_answers=checklist_answers || '{\"item0\":\"ok\"}' where id='e5af768f-379d-43b7-a163-2d93d36c6dc0'; insert into tsnu_withdrawals values('T1737','{}','e5af768f-379d-43b7-a163-2d93d36c6dc0')");
 await refuses(/GUARDIA_TSNU_OBERTA/);
 await db.exec("delete from tsnu_withdrawals where shift_id is not null");
 const history=await snapshot(tables.slice(2));
 await db.exec(sql);const once=await snapshot();await db.exec(sql);assert.deepEqual(await snapshot(),once);
 for(const unit of ['T1737','T1739','T1742']) {
  assert.equal((await db.query('select active from tsnu_units where lot=$1 and unit=$2',[lot,unit])).rows[0].active,false);
  assert.ok((await db.query('select active from device_authorizations where lot=$1 and unit=$2',[lot,unit])).rows.every(r=>r.active===false));
 }
 for(const table of tables.slice(0,2)) {
  assert.equal((await db.query(`select active from ${table} where lot='Other lot'`)).rows[0].active,true);
  assert.equal((await db.query(`select active from ${table} where unit='T1743'`)).rows[0].active,true);
 }
 const after=await snapshot(tables.slice(2));
 const stripClosure=rows=>rows.map(r=>{
  const value={...r.r};
  if(verified.some(([id])=>id===value.id))for(const key of ['ended_at','close_source','recovered_at','recovery_reason'])delete value[key];
  return value;
 }).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));
 assert.deepEqual(after.map(stripClosure),history.map(stripClosure));
 const closed=(await db.query("select id,(ended_at at time zone 'Europe/Madrid')::text as ended,close_source,recovery_reason from tsnu_shift_sessions where id is not null order by unit")).rows;
 assert.equal(closed.length,2);
 assert.match(String(closed[0].ended),/2026-09-23/);assert.match(String(closed[1].ended),/2026-12-03/);
 assert.ok(closed.every(r=>r.close_source==='recovery' && r.recovery_reason==='OWNER_APPROVED_UNIT_RETIREMENT_2026_12_04'));
 console.log('PASS: retirement scoped to Lot 5; preserves history, assignments and other units/lots; replay safe; missing units/open shifts roll back.');
}finally{await db.close();}
