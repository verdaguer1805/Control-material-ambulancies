// Isolated PGlite only; never connects to Supabase.
import {PGlite} from '../tmp/warehouse-db-test/node_modules/@electric-sql/pglite/dist/index.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const db = new PGlite();
const lot = 'Lot 5 · Girona - Alt Maresme';
const sql = fs.readFileSync(new URL('../sql/add-retire-tsnu-olot-2026-12-16.sql', import.meta.url), 'utf8');

try {
  await db.exec(`
    create table public.tsnu_units(lot text,zone text,unit text,active boolean,primary key(lot,zone,unit));
    create table public.tsnu_unit_assignments(lot text,zone text,unit text,warehouse_id text,primary key(lot,unit));
    create table public.tsnu_shift_sessions(lot text,unit text,ended_at timestamptz);
    create table public.device_authorizations(user_id text,lot text,unit text,active boolean);
  `);
  await db.query(`insert into public.tsnu_units values ($1,'Olot','T1743',true),($1,'Girona','T1650',false)`, [lot]);
  await db.query(`insert into public.tsnu_unit_assignments values($1,'Olot','T1743','lot5_olot_central')`, [lot]);
  await db.query(`insert into public.device_authorizations values('phone-1743',$1,'T1743',true)`, [lot]);

  await db.query(`insert into public.tsnu_shift_sessions values($1,'T1743',null)`, [lot]);
  await assert.rejects(db.exec(sql), /T1743_GUARDIA_OBERTA_NO_SHA_TOCAT_RES/);
  await db.exec('rollback');
  assert.equal((await db.query('select active from public.tsnu_units where lot=$1 and unit=$2',[lot,'T1650'])).rows[0].active,false);

  await db.query(`update public.tsnu_shift_sessions set ended_at=now() where lot=$1 and unit='T1743'`, [lot]);
  await db.exec(sql);
  await db.exec(sql);
  assert.deepEqual((await db.query(`select unit,zone,active from public.tsnu_units where lot=$1 and zone='Olot' and unit in ('T1650','T1652','T1743') order by unit`, [lot])).rows, [
    {unit:'T1650',zone:'Olot',active:true},
    {unit:'T1652',zone:'Olot',active:true},
    {unit:'T1743',zone:'Olot',active:false},
  ]);
  assert.equal((await db.query(`select active from public.tsnu_units where lot=$1 and zone='Girona' and unit='T1650'`, [lot])).rows[0].active, false);
  assert.equal((await db.query(`select active from public.device_authorizations where unit='T1743'`)).rows[0].active,false);
  assert.equal((await db.query(`select count(*)::int as n from public.tsnu_unit_assignments where unit='T1743'`)).rows[0].n,1);
  console.log('PASS: new Olot units are replay-safe; open T1743 guard blocks atomically; T1743 history/assignment is retained and active authorization is disabled.');
} finally {
  await db.close();
}
