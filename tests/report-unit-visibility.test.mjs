import test from 'node:test';
import assert from 'node:assert/strict';
import {reportUnitVisible,filterReportUnits} from '../src/report-unit-visibility.mjs';
const lot='Lot 5 · Girona - Alt Maresme';

test('Figueres exclusions do not affect other lots, zones or neighbouring units',()=>{
 for(const unit of ['G206','G216','G303','G306']) {
  assert.equal(reportUnitVisible(lot,'Figueres',unit),false);
  assert.equal(reportUnitVisible(lot,'Figueres',` ${unit.toLowerCase()} `),false);
  for(const zone of ['Olot','Girona','Blanes'])assert.equal(reportUnitVisible(lot,zone,unit),true);
  assert.equal(reportUnitVisible('Another lot','Figueres',unit),true);
 }
 for(const unit of ['G205','G215','G305','G460','G461','G462','G463','G464','G465','G466','G467'])
  assert.equal(reportUnitVisible(lot,'Figueres',unit),true);
});

test('Figueres reports omit excluded units, including missing-checklist roster, without mutating source data',()=>{
 const rows=['G206','G216','G303','G306','G460'].map(unit=>({unit}));
 const data={records:rows,submissions:rows,svbChecklists:rows,svbRoster:rows,bpChecklists:rows,
  vehicleAudits:[{vehicle:'5519'}],tsnu:{shifts:[{unit:'T1716'}],withdrawals:[],roster:[{unit:'K1368'}]}};
 const original=JSON.stringify(data),result=filterReportUnits(data,lot,'Figueres');
 for(const key of ['records','submissions','svbChecklists','svbRoster','bpChecklists'])
  assert.deepEqual(result[key],[{unit:'G460'}]);
 assert.equal(JSON.stringify(data),original);
 assert.deepEqual(result.vehicleAudits,data.vehicleAudits);
 assert.deepEqual(result.tsnu,data.tsnu);
 assert.deepEqual(filterReportUnits(data,lot,'Girona'),data);
 assert.deepEqual(filterReportUnits(data,'Another lot','Figueres'),data);
});
test('temporary exclusions apply only to the requested report scope',()=>{
 for(const unit of ['G205','G215','G305']) {
  assert.equal(reportUnitVisible(lot,'Olot',unit),false);
  assert.equal(reportUnitVisible(lot,'Girona',unit),true);
  assert.equal(reportUnitVisible('Another lot','Olot',unit),true);
 }
 assert.equal(reportUnitVisible(lot,'Olot','G450'),true);
});
test('report filters hide both real and missing records without modifying history or audits',()=>{
 const records=[{unit:'G205'},{unit:'G450'},{unit:'G305'},{unit:'G215'}];
 const data={records,submissions:records,svbChecklists:records,svbRoster:records,vehicleAudits:[{vehicle:'5439'}],tsnu:{shifts:[{unit:'T1735'}],withdrawals:[],roster:[]}};
 const original=JSON.stringify(data),result=filterReportUnits(data,lot,'Olot');
 for(const key of ['records','submissions','svbChecklists','svbRoster'])assert.deepEqual(result[key],[{unit:'G450'}]);
 assert.equal(JSON.stringify(data),original);
 assert.deepEqual(result.vehicleAudits,data.vehicleAudits);
 assert.deepEqual(result.tsnu.shifts,[{unit:'T1735'}]);
 assert.equal(filterReportUnits({...data,svbRoster:null},lot,'Olot').svbRoster,null);
});
