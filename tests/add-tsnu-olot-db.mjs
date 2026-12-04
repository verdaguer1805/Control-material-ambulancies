// Isolated database only; never connects to Supabase.
import {PGlite} from '../tmp/warehouse-db-test/node_modules/@electric-sql/pglite/dist/index.js';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {TSNU_UNITS,tsnuWarehouse,validateUnitChecklist} from '../src/unit-checklist-config.mjs';
import {tsnuChecklistType,tsnuChecklistItems} from '../src/tsnu-checklist-catalog.mjs';
const db=new PGlite(),lot='Lot 5 · Girona - Alt Maresme';
const sql=readFileSync(new URL('../sql/add-tsnu-olot-2026-12-04.sql',import.meta.url),'utf8');
const tables=['warehouses','tsnu_units','tsnu_unit_assignments','tsnu_shift_sessions','device_authorizations','stock_movements'];
async function snapshot(){return Promise.all(tables.map(async t=>(await db.query(`select to_jsonb(t) r from ${t} t order by to_jsonb(t)::text`)).rows));}
async function refuses(pattern){const before=await snapshot();await assert.rejects(db.exec(sql),pattern);await db.exec('rollback');assert.deepEqual(await snapshot(),before);}
try{
 await db.exec(`create table warehouses(id text primary key,lot text,zone text,kind text);
 create table tsnu_units(lot text,zone text,unit text,active boolean,primary key(lot,zone,unit));
 create table tsnu_unit_assignments(lot text,zone text,unit text,warehouse_id text,checklist_version text,primary key(lot,unit));
 create table tsnu_shift_sessions(lot text,zone text,unit text,warehouse_id text,ended_at timestamptz,answers jsonb);
 create table device_authorizations(unit text,active boolean);
 create table stock_movements(material text,quantity int);
 insert into device_authorizations values('T1743',true);
 insert into stock_movements values('Gasas',3);
 insert into tsnu_units values('Other lot','Olot','T1647',true);`);
 await refuses(/MAGATZEM_CENTRAL/);
 await db.query("insert into warehouses values('lot5_olot_central',$1,'Olot','central')",[lot]);
 await db.query("insert into tsnu_units values($1,'Girona','T1647',true)",[lot]);
 await refuses(/ASSIGNACIO_EXISTENT/);
 await db.query("delete from tsnu_units where lot=$1",[lot]);
 await db.query("insert into tsnu_unit_assignments values($1,'Olot','T1647','wrong','old')",[lot]);
 await refuses(/ASSIGNACIO_EXISTENT/);
 await db.exec('delete from tsnu_unit_assignments');
 await db.query("insert into tsnu_shift_sessions values($1,'Girona','T1647','other',null,'{\"item\":\"ok\"}')",[lot]);
 await refuses(/ASSIGNACIO_EXISTENT/);
 await db.exec('update tsnu_shift_sessions set ended_at=now()');
 const before=await snapshot();await db.exec(sql);const once=await snapshot();await db.exec(sql);assert.deepEqual(await snapshot(),once);
 assert.deepEqual(once.slice(3),before.slice(3));
 assert.deepEqual(once[0],before[0]);
 assert.equal((await db.query("select active from tsnu_units where lot='Other lot'")).rows[0].active,true);
 for(const unit of ['T1647','T1648','T1649']) {
  assert.equal((await db.query('select active from tsnu_units where lot=$1 and unit=$2',[lot,unit])).rows[0].active,true);
  assert.equal((await db.query('select warehouse_id from tsnu_unit_assignments where lot=$1 and unit=$2',[lot,unit])).rows[0].warehouse_id,'lot5_olot_central');
  assert.equal(tsnuWarehouse(unit,lot,'Olot'),'Olot');assert.equal(tsnuChecklistType(unit),'T');
  assert.deepEqual(tsnuChecklistItems(unit),tsnuChecklistItems('T1651'));
  assert.equal(validateUnitChecklist({lot,zone:'Olot',unit,service:'TSNU',warehouse:'Olot',warehouseId:'lot5_olot_central'},TSNU_UNITS[lot].Olot).checklist,'TSNU');
 }
 console.log('PASS: 3 TSNU Tango units assigned to central Olot; replay safe; conflicts roll back; history, permissions, stock and other lots unchanged.');
}finally{await db.close();}
