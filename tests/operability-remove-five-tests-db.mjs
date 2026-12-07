import {PGlite} from '../tmp/warehouse-db-test/node_modules/@electric-sql/pglite/dist/index.js';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const source=readFileSync(new URL('../sql/operability-remove-five-tests-20261207.sql',import.meta.url),'utf8');
const targets=[...source.matchAll(/\('([a-f0-9-]+)','(G216|SL50)','([a-f0-9]+)'\)/g)].map(([,id,unit,hash])=>({id,unit,hash}));
assert.equal(targets.length,5);assert.equal(targets.filter(t=>t.unit==='SL50').length,3);
const keep=[['831897a1-1ad2-42a4-bb32-798f6b2208eb','G415'],['b0fe1e9d-adf2-4dd1-af10-f02e2c31eec4','G452'],['68d3e8be-816a-4e32-bb1f-768e8329d3e9','G450']];
for(const scenario of ['normal','changed','missing','open','g415-changed','additional-real']){
 const db=new PGlite();
 try{
  await db.exec(`create schema app_private;create role anon;create role authenticated;
   create table unit_operability_incidents(id uuid primary key,lot text,zone text,unit text,vehicle text,started_at timestamptz,ended_at timestamptz,description text);
   create table untouched_work(id integer primary key,payload text);insert into untouched_work values(1,'pending checklist and stock');`);
  for(const [id,unit] of [...targets.map(t=>[t.id,t.unit]),...keep])await db.query('insert into unit_operability_incidents values($1,$2,$3,$4,$5,$6,$7,$8)',[id,'Lot 5 · Girona - Alt Maresme',unit==='G216'?'Figueres':'Girona',unit,'fixture','2026-12-01T10:00:00Z','2026-12-01T11:00:00Z','fixture only']);
  const hashes=(await db.query('select id,md5(to_jsonb(i)::text) as hash from unit_operability_incidents i')).rows;
  let sql=source;for(const t of [...targets,{id:keep[0][0],hash:'4e243174441b3ad32e1257dff296903a'}])sql=sql.replaceAll(t.hash,hashes.find(r=>r.id===t.id).hash);
  if(scenario==='changed')await db.query("update unit_operability_incidents set description='Changed since diagnosis' where id=$1",[targets[0].id]);
  if(scenario==='missing')await db.query('delete from unit_operability_incidents where id=$1',[targets[0].id]);
  if(scenario==='open'){
   await db.query('update unit_operability_incidents set ended_at=null where id=$1',[targets[0].id]);
   const newHash=(await db.query('select md5(to_jsonb(i)::text) as hash from unit_operability_incidents i where id=$1',[targets[0].id])).rows[0].hash;
   sql=sql.replaceAll(hashes.find(r=>r.id===targets[0].id).hash,newHash);
  }
  if(scenario==='g415-changed')await db.query("update unit_operability_incidents set description='New description' where unit='G415'");
  if(scenario==='additional-real')await db.exec("insert into unit_operability_incidents values('00000000-0000-4000-8000-000000000001','Lot 7','Other zone','SL50','real','2026-12-07T10:00:00Z',null,'Real new incident')");
  const snapshot=async()=>JSON.stringify((await db.query('select * from unit_operability_incidents order by id')).rows);
  const before=await snapshot(),keepBefore=(await db.query("select * from unit_operability_incidents where unit in ('G450','G452','G415') order by id")).rows;
  if(['normal','additional-real'].includes(scenario)){
   await db.exec(sql);await db.exec(sql);
   assert.equal((await db.query('select count(*)::int as n from app_private.operability_test_archive_20261207')).rows[0].n,5);
   assert.equal((await db.query('select count(*)::int as n from unit_operability_incidents')).rows[0].n,scenario==='normal'?3:4);
   assert.deepEqual((await db.query("select * from unit_operability_incidents where unit in ('G450','G452','G415') order by id")).rows,keepBefore);
   await db.exec('set role authenticated');await assert.rejects(db.query('select * from app_private.operability_test_archive_20261207'),/permission denied/);await db.exec('reset role');
   // Recovery copies contain every original field and can restore all five rows.
   await db.exec('insert into unit_operability_incidents select (jsonb_populate_record(null::unit_operability_incidents,before_record)).* from app_private.operability_test_archive_20261207');
   assert.equal(await snapshot(),before);
  }else{
   await assert.rejects(db.exec(sql),/NO_CHANGES/);await db.exec('rollback');assert.equal(await snapshot(),before);
  }
  assert.equal((await db.query('select payload from untouched_work')).rows[0].payload,'pending checklist and stock');
  console.log('PASS cleanup SQL:',scenario);
 }finally{await db.close();}
}
