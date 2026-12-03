// Isolated PostgreSQL fixtures. Never connects to Supabase.
import {PGlite} from '../tmp/warehouse-db-test/node_modules/@electric-sql/pglite/dist/index.js';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const db=new PGlite(),lot='Lot 5 · Girona - Alt Maresme';
const sql=readFileSync(new URL('../sql/tsnu-lot5-zones-2026-12-03.sql',import.meta.url),'utf8');
const rows=[['KE1401','Figueres','Girona','1215NLP'],['KE1402','Figueres','Girona','1216NLP'],['KE1399','Blanes','Figueres','1214NLP'],['KE1400','Blanes','Figueres','1210NLP']];
const tables=['tsnu_units','tsnu_unit_assignments','fleet_vehicle_registry','tsnu_shift_sessions'];
async function snapshot(){return Promise.all(tables.map(async t=>(await db.query(`select to_jsonb(t) r from ${t} t order by to_jsonb(t)::text`)).rows));}
async function refuses(pattern){const before=await snapshot();await assert.rejects(db.exec(sql),pattern);await db.exec('rollback');assert.deepEqual(await snapshot(),before);}
try{
 await db.exec(`create table tsnu_units(lot text,zone text,unit text,active boolean,primary key(lot,zone,unit));
 create table tsnu_unit_assignments(lot text,zone text,unit text,warehouse_id text,primary key(lot,unit),foreign key(lot,zone,unit) references tsnu_units);
 create table fleet_vehicle_registry(lot text,vehicle text,plate text,reference_zone text,primary key(lot,vehicle));
 create table tsnu_shift_sessions(lot text,zone text,unit text,ended_at timestamptz,checklist_answers jsonb);`);
 for(const [unit,old,,plate] of rows){
  await db.query('insert into tsnu_units values($1,$2,$3,true)',[lot,old,unit]);
  await db.query('insert into fleet_vehicle_registry values($1,$2,$3,$4)',[lot,unit,plate,old]);
 }
 await db.query("insert into tsnu_units values('Other lot','Olot','KE1401',true)");
 await db.query("insert into tsnu_shift_sessions values($1,'Figueres','KE1401',now(),'{\"ke-1\":\"ok\"}')",[lot]);
 await db.query("insert into tsnu_units values($1,'Olot','K1375',true)",[lot]);
 await refuses(/K1375_JA_EXISTEIX/);
 await db.exec("delete from tsnu_units where unit='K1375'");
 await db.query("insert into tsnu_unit_assignments values($1,'Figueres','KE1401','old-warehouse')",[lot]);
 await refuses(/ASSIGNACIO_MAGATZEM_EXISTENT/);
 await db.exec('delete from tsnu_unit_assignments');
 await db.exec('update tsnu_shift_sessions set ended_at=null');
 await refuses(/GUARDIA_TSNU_OBERTA/);
 await db.exec('update tsnu_shift_sessions set ended_at=now()');
 await db.exec("update fleet_vehicle_registry set plate='9999XXX' where vehicle='KE1401'");
 await refuses(/MATRICULA_O_ZONA_DIFERENT/);
 await db.exec("update fleet_vehicle_registry set plate='1215NLP' where vehicle='KE1401'");
 const history=(await db.query('select * from tsnu_shift_sessions')).rows;
 await db.exec(sql);const once=await snapshot();await db.exec(sql);assert.deepEqual(await snapshot(),once);
 for(const [unit,old,zone] of rows){
  assert.equal((await db.query('select zone from tsnu_units where lot=$1 and unit=$2 and active',[lot,unit])).rows[0].zone,zone);
  assert.equal((await db.query('select active from tsnu_units where lot=$1 and unit=$2 and zone=$3',[lot,unit,old])).rows[0].active,false);
 }
 assert.equal((await db.query("select zone from tsnu_units where unit='K1375'")).rows[0].zone,'Figueres');
 assert.deepEqual((await db.query("select zone,active from tsnu_units where unit='B1103'")).rows,[{zone:'Figueres',active:false}]);
 await db.exec("update tsnu_units set active=true where unit='B1103'");
 await refuses(/B1103_JA_CONFIGURADA/);
 assert.equal((await db.query("select active from tsnu_units where lot='Other lot'")).rows[0].active,true);
 assert.deepEqual((await db.query('select * from tsnu_shift_sessions')).rows,history);
 console.log('PASS: replay safe; conflicts roll back; history, permissions and other lots preserved.');
}finally{await db.close();}
