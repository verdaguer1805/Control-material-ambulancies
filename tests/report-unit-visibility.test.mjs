import test from 'node:test';
import assert from 'node:assert/strict';
import {reportUnitVisible,filterReportUnits} from '../src/report-unit-visibility.mjs';

const lot='Lot 5 · Girona - Alt Maresme';

test('G2/G3 VIR recuperades són visibles a la seva zona i no es barregen entre lots',()=>{
 for(const [zone,units] of Object.entries({
  Olot:['G205','G215','G305'],
  Figueres:['G206','G216','G303','G306'],
 })) {
  for(const unit of units) {
   assert.equal(reportUnitVisible(lot,zone,unit),true);
   assert.equal(reportUnitVisible(lot,zone,` ${unit.toLowerCase()} `),true);
   assert.equal(reportUnitVisible('Another lot',zone,unit),true);
  }
 }
});

test('els informes conserven registres reals i pendents sense mutar la font',()=>{
 const rows=['G206','G216','G303','G306','G460'].map(unit=>({unit}));
 const data={records:rows,submissions:rows,svbChecklists:rows,svbRoster:rows,bpChecklists:rows,
  vehicleAudits:[{vehicle:'5519'}],tsnu:{shifts:[{unit:'T1716'}],withdrawals:[],roster:[{unit:'K1368'}]}};
 const original=JSON.stringify(data),result=filterReportUnits(data,lot,'Figueres');
 for(const key of ['records','submissions','svbChecklists','svbRoster','bpChecklists'])
  assert.deepEqual(result[key],rows);
 assert.equal(JSON.stringify(data),original);
 assert.deepEqual(result.vehicleAudits,data.vehicleAudits);
 assert.deepEqual(result.tsnu,data.tsnu);
 assert.deepEqual(filterReportUnits(data,lot,'Girona'),data);
 assert.deepEqual(filterReportUnits(data,'Another lot','Figueres'),data);
});

test('la visibilitat no elimina unitats VIR ni historial d’inoperativitats',()=>{
 const records=[{unit:'G205'},{unit:'G450'},{unit:'G305'},{unit:'G215'}];
 const data={records,submissions:records,svbChecklists:records,svbRoster:records,vehicleAudits:[{vehicle:'5439'}],tsnu:{shifts:[{unit:'T1735'}],withdrawals:[],roster:[]}};
 const original=JSON.stringify(data),result=filterReportUnits(data,lot,'Olot');
 for(const key of ['records','submissions','svbChecklists','svbRoster'])assert.deepEqual(result[key],records);
 assert.equal(JSON.stringify(data),original);
 assert.deepEqual(result.vehicleAudits,data.vehicleAudits);
 assert.deepEqual(result.tsnu.shifts,[{unit:'T1735'}]);
 assert.equal(filterReportUnits({...data,svbRoster:null},lot,'Olot').svbRoster,null);
});
