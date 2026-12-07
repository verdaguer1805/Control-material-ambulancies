// Isolated PostgreSQL test. No production connection.
import {PGlite} from '../tmp/warehouse-db-test/node_modules/@electric-sql/pglite/dist/index.js';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {TSNU_UNITS} from '../src/unit-checklist-config.mjs';
import {TSNU_FLEET_ADDITIONS} from '../src/tsnu-fleet-additions.mjs';
const sql=readFileSync(new URL('../sql/tsnu-girona-twenty-two-2026-12-07.sql',import.meta.url),'utf8');
const lot='Lot 5 · Girona - Alt Maresme';
const rows=[...sql.matchAll(/\('((?:K|KE|T)\d+)','(Blanes|Figueres)','(\d{4}[A-Z]{3})'\)/g)].map(m=>m.slice(1));
assert.equal(rows.length,22);
const db=new PGlite();
const tables=['tsnu_units','tsnu_unit_assignments','fleet_vehicle_registry','device_authorizations','tsnu_shift_sessions','history_fixture'];
async function snapshot(names=tables){return Promise.all(names.map(async t=>(await db.query(`select to_jsonb(t) r from ${t} t order by to_jsonb(t)::text`)).rows));}
async function refuses(pattern){const before=await snapshot();await assert.rejects(db.exec(sql),pattern);await db.exec('rollback');assert.deepEqual(await snapshot(),before);}
try{
 await db.exec(`create table tsnu_units(lot text,zone text,unit text,active boolean,primary key(lot,zone,unit));
 create table tsnu_unit_assignments(lot text,zone text,unit text,warehouse_id text,primary key(lot,unit),foreign key(lot,zone,unit) references tsnu_units);
 create table fleet_vehicle_registry(lot text,vehicle text,plate text,reference_zone text,primary key(lot,vehicle));
 create table device_authorizations(lot text,unit text,active boolean);
 create table tsnu_shift_sessions(lot text,zone text,unit text,ended_at timestamptz,checklist_answers jsonb);
 create table history_fixture(kind text,payload jsonb);
 insert into history_fixture values('stock','{"quantity":25}'),('consumption','{"unit":"K1360","quantity":2}'),('incident','{"unit":"T1715","zone":"Figueres"}');`);
 for(const [unit,old,plate] of rows){
  await db.query('insert into tsnu_units values($1,$2,$3,true)',[lot,old,unit]);
  await db.query('insert into fleet_vehicle_registry values($1,$2,$3,$4)',[lot,unit,plate,old]);
  await db.query("insert into tsnu_shift_sessions values($1,$2,$3,now(),'{\"answer\":\"ok\",\"note\":\"saved\"}')",[lot,old,unit]);
 }
 await db.query("insert into tsnu_units values('Lot 7','Other zone','OTHER',true)");
 await db.query('insert into device_authorizations values($1,$2,true)',[lot,'K1360']);
 await refuses(/MOBIL_ACTIU/);
 await db.exec('update device_authorizations set active=false');
 await db.exec("update tsnu_shift_sessions set ended_at=null where unit='T1701'");
 await refuses(/GUARDIA_OBERTA/);
 await db.exec('update tsnu_shift_sessions set ended_at=now() where ended_at is null');
 await db.query("insert into tsnu_unit_assignments values($1,'Blanes','K1361','original-warehouse')",[lot]);
 await refuses(/ASSIGNACIO_EXISTENT/);
 await db.exec('delete from tsnu_unit_assignments');
 await db.exec("update fleet_vehicle_registry set plate='0000XXX' where vehicle='K1362'");
 await refuses(/MATRICULA_O_ZONA/);
 await db.exec("update fleet_vehicle_registry set plate='9116NLL' where vehicle='K1362'");
 await db.query("insert into tsnu_units values($1,'Olot','K1363',true)",[lot]);
 await refuses(/CATALOG_CANVIAT/);
 await db.exec("delete from tsnu_units where zone='Olot'");
 const history=await snapshot(['device_authorizations','tsnu_shift_sessions','history_fixture','tsnu_unit_assignments']);
 await db.exec(sql);const once=await snapshot();await db.exec(sql);assert.deepEqual(await snapshot(),once);
 assert.deepEqual(await snapshot(['device_authorizations','tsnu_shift_sessions','history_fixture','tsnu_unit_assignments']),history);
 for(const [unit,old,plate] of rows){
  assert.deepEqual((await db.query('select zone,active from tsnu_units where lot=$1 and unit=$2 order by active desc',[lot,unit])).rows,[{zone:'Girona',active:true},{zone:old,active:false}]);
  assert.deepEqual((await db.query('select reference_zone,plate from fleet_vehicle_registry where lot=$1 and vehicle=$2',[lot,unit])).rows,[{reference_zone:'Girona',plate}]);
  assert.deepEqual(Object.entries(TSNU_UNITS[lot]).filter(([,units])=>Object.hasOwn(units,unit)).map(([zone])=>zone),['Girona']);
  assert.equal(TSNU_FLEET_ADDITIONS.find(r=>r.unit===unit)?.plate,plate);
 }
 assert.equal((await db.query("select active from tsnu_units where lot='Lot 7'")).rows[0].active,true);
 assert.doesNotMatch(sql,/\b(update|insert into|delete from)\s+public\.(tsnu_unit_assignments|tsnu_shift_sessions|device_authorizations|warehouse_inventory|stock_movements|tsnu_withdrawals)\b/i);
 console.log('PASS: 22 units Girona; old rows and history intact; replay safe; active phones, shifts, assignments and unexpected state abort atomically; other lots unchanged; local selectors agree.');
}finally{await db.close();}
