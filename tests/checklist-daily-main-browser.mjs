// Actual main.jsx smoke; only the Supabase transport is replaced. No production access.
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {createServer} from 'vite';
import {chromium} from 'file:///C:/Users/canpi/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const server=await createServer({root,configFile:false,optimizeDeps:{entries:['index.html']},server:{host:'127.0.0.1',port:0,watch:null},logLevel:'error'});
await server.listen();const base=`http://127.0.0.1:${server.httpServer.address().port}`;
const browser=await chromium.launch({headless:true,channel:'msedge'});
const lot='Lot 5 · Girona - Alt Maresme',selector='dialog[data-checklist-daily-reminder]';
let checks=0,external=0;const errors=[];const pass=s=>{checks++;console.log('PASS',s);};
const shown=p=>p.locator(selector).waitFor({state:'visible'});
const absent=async p=>{await p.waitForTimeout(80);assert.equal(await p.locator(selector).count(),0);};
async function setup({unit='G450',checklist='SVB',time='2026-11-29T10:00:00Z',holdOperability=false,pendingOperability=false}={}){
 const context=await browser.newContext({viewport:{width:390,height:844},timezoneId:'Europe/Madrid',serviceWorkers:'block'});context.setDefaultTimeout(12000);
 let releaseOperability=null,markOperabilityRequested;
 const operabilityRequested=new Promise(resolve=>{markOperabilityRequested=resolve;});
 await context.route('**/*',route=>{
  const url=new URL(route.request().url());
  if(url.origin!==base){external++;return route.abort();}
  if(holdOperability&&url.pathname==='/src/UnitOperability.jsx')return new Promise(resolve=>{
   releaseOperability=()=>{holdOperability=false;resolve(route.continue());};markOperabilityRequested();
  });
  if(/^\/src\/supabase(?:\.js)?$/.test(url.pathname))return route.fulfill({contentType:'application/javascript',body:`
   export const hasSupabaseConnection=true;
   export const ensureAnonymousSession=async()=>({user:{id:'local-main-smoke'},access_token:'local-only'});
   export const supabase={rpc:(name,args)=>{const p=window.__localRpc(name,args);p.abortSignal=()=>p;return p;},
    from:()=>{const target={then:r=>Promise.resolve({data:[],error:null}).then(r)};return new Proxy(target,{get:(o,k)=>k==='then'?o.then:()=>new Proxy(o,{get:(x,key)=>key==='then'?x.then:()=>x})});}};
  `});
  return route.continue();
 });
 await context.addInitScript(({unit,checklist,lot,pendingOperability})=>{
  if(!localStorage.getItem('main-smoke-seeded')){
   localStorage.setItem('main-smoke-seeded','1');localStorage.setItem('cma_unit',unit);localStorage.setItem('cma_lot',lot);localStorage.setItem('cma_shift_start','07:00');
   localStorage.setItem('cma_unit_checklist_v1',JSON.stringify({unit,lot,zone:'Olot',service:'TSU',checklist,shift:'07:00'}));
   localStorage.setItem('cma_svb_vehicle_label_v2:'+unit,'5439');
   if(pendingOperability)localStorage.setItem(`cma_unit_operability_v1:${encodeURIComponent(lot)}:${encodeURIComponent(unit)}`,JSON.stringify({lot,unit,confirmed:null,pending:[{
    type:'start',id:'99999999-aaaa-4444-bbbb-000000000001',lot,unit,vehicle:'5439',reason:'maintenance',hasPatient:false,incidentReference:'',description:'Local-only offline regression',justification:'',at:'2026-11-29T09:50:00.000Z',
   }]}));
  }
  window.__dailyReminderMounts=0;
  new MutationObserver(records=>{for(const record of records)for(const node of record.addedNodes)if(node.nodeType===1){
   if(node.matches('dialog[data-checklist-daily-reminder]'))window.__dailyReminderMounts++;
   window.__dailyReminderMounts+=node.querySelectorAll('dialog[data-checklist-daily-reminder]').length;
  }}).observe(document,{childList:true,subtree:true});
  window.__rpcCalls=[];window.__holdSave=false;window.__saveResolve=null;
  window.__localRpc=(name,args)=>{
   window.__rpcCalls.push({name,args});
   if(name==='get_device_authorization')return Promise.resolve({data:{authorized:true,enforcement_enabled:true,unit,lot,current_version:1,device_version:1},error:null});
   if(name==='get_material_configuration')return Promise.resolve({data:[],error:null});
   if(pendingOperability&&/operability|inoperability/.test(name))return Promise.resolve({data:null,error:{message:'Failed to fetch'}});
   if(name==='save_guard_consumption'&&window.__holdSave)return new Promise(resolve=>window.__saveResolve=resolve);
   return Promise.resolve({data:null,error:null});
  };
 },{unit,checklist,lot,pendingOperability});
 async function open(at=time){
  const p=await context.newPage();await p.clock.install({time:new Date(at)});await p.clock.setFixedTime(new Date(at));p.on('pageerror',e=>errors.push(e.message));
  await p.goto(base+'/',{waitUntil:'domcontentloaded'});await p.getByText('Dispositivo autorizado',{exact:true}).waitFor();
  // With Date frozen, trigger the existing focus check after the critical UI loads.
  if(!holdOperability){await p.locator('.unit-operability').waitFor();await p.evaluate(()=>dispatchEvent(new Event('focus')));await p.clock.runFor(100);}
  return p;
 }
 return {context,page:await open(),open,operabilityRequested,releaseOperability:()=>releaseOperability(),close:()=>context.close()};
}
const changeTime=async(p,time)=>{await p.clock.setFixedTime(new Date(time));await p.evaluate(()=>dispatchEvent(new Event('focus')));await p.clock.runFor(100);};
const chooseGauze=async p=>{await p.getByPlaceholder('Escribe el nombre del material...').fill('Gasas 20x20');const row=p.locator('.material').filter({hasText:'Gasas 20x20'});await row.getByRole('button',{name:'+',exact:true}).click();return row;};
try{
 {
  const c=await setup();let p=c.page;await shown(p);
  assert.equal(await p.locator(selector).getByRole('button').count(),1);
  await p.locator(selector).getByRole('button',{name:'Aceptar',exact:true}).click();await absent(p);
  const row=await chooseGauze(p);assert.equal(await row.locator('.qty').innerText(),'1');
  await p.getByRole('button',{name:'Guardar consumo',exact:true}).click();
  await p.waitForFunction(()=>JSON.parse(localStorage.getItem('cma_records')||'[]').some(r=>r.synced));
  const stored=await p.evaluate(()=>localStorage.getItem('cma_records'));
  assert.equal(JSON.parse(stored)[0].entries[0].materials['Gasas 20x20'],1);
  await p.getByRole('button',{name:'Checklist',exact:true}).click();await p.waitForURL('**/svb-zones.html?*');
  await p.getByRole('link',{name:'← Registro de consumo',exact:true}).click();await p.getByText('Dispositivo autorizado',{exact:true}).waitFor();await absent(p);
  assert.equal(await p.evaluate(()=>localStorage.getItem('cma_records')),stored);
  await p.close();p=await c.open();await absent(p);assert.equal(await p.evaluate(()=>localStorage.getItem('cma_records')),stored);
  await changeTime(p,'2026-11-30T10:00:00Z');await p.clock.runFor(30100);await shown(p);
  await p.locator(selector).getByRole('button',{name:'Aceptar',exact:true}).click();
  assert.equal(await p.evaluate(()=>localStorage.getItem('cma_records')),stored);await chooseGauze(p);
  await p.getByRole('button',{name:'Guardar consumo',exact:true}).click();
  await p.waitForFunction(()=>JSON.parse(localStorage.getItem('cma_records')||'[]').length===2);
  assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.getItem('cma_records')).map(r=>r.id)),['291126','301126']);
  pass('Actual main: accept, consume/save, enter/exit SVB checklist, close/reopen and next guard work without altering previous consumption');await c.close();
 }
 {
  const c=await setup({time:'2026-11-29T09:59:00Z'}),p=c.page;await absent(p);await chooseGauze(p);
  await p.evaluate(()=>window.__holdSave=true);await p.getByRole('button',{name:'Guardar consumo',exact:true}).click();
  // Still inside the new 20-second consumption deadline, the reminder must defer.
  await p.waitForFunction(()=>Boolean(window.__saveResolve));await changeTime(p,'2026-11-29T10:00:00Z');await p.clock.runFor(10100);await absent(p);
  await p.evaluate(()=>{window.__holdSave=false;window.__saveResolve({data:null,error:{message:'Failed to fetch'}});});
  await p.waitForFunction(()=>JSON.parse(localStorage.getItem('cma_records'))[0].synced===false);await p.clock.runFor(100);await absent(p);
  // The connection-error notice has priority for seven seconds.
  await p.clock.runFor(7100);
  await p.evaluate(()=>dispatchEvent(new Event('focus')));await shown(p);await p.locator(selector).getByRole('button',{name:'Aceptar',exact:true}).click();
  await p.getByRole('button',{name:'Sincronizar pendientes (1)',exact:true}).click();
  await p.waitForFunction(()=>JSON.parse(localStorage.getItem('cma_records'))[0].synced===true);await absent(p);
  assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('cma_records'))[0].entries[0].materials['Gasas 20x20']),1);
  pass('Actual main: active consumption request defers reminder; failed send preserves pending material and retry remains usable');await c.close();
 }
 {
  const c=await setup({unit:'BP52',checklist:'Polivalente',time:'2026-11-29T09:59:00Z'}),p=c.page;
  await p.getByRole('button',{name:'Checklist BP · Polivalente',exact:true}).click();await changeTime(p,'2026-11-29T10:00:00Z');await p.clock.runFor(30100);await absent(p);
  await p.getByRole('button',{name:'Cerrar checklist',exact:true}).click();await shown(p);await p.locator(selector).getByRole('button',{name:'Aceptar',exact:true}).click();await chooseGauze(p);
  await p.getByRole('button',{name:'Guardar consumo',exact:true}).click();await p.waitForFunction(()=>JSON.parse(localStorage.getItem('cma_records')||'[]').some(r=>r.synced));
  pass('Actual main BP: open checklist is not interrupted; close returns reminder then consumption save works');await c.close();
 }
 {
  const c=await setup({holdOperability:true,pendingOperability:true}),p=c.page;await c.operabilityRequested;
  const key=`cma_unit_operability_v1:${encodeURIComponent(lot)}:G450`;
  const original=await p.evaluate(key=>localStorage.getItem(key),key);
  assert.equal(await p.locator('.unit-operability').count(),0);
  assert.equal(await p.locator('.unit-header[data-unit-operability-active="true"]').count(),1);
  // The real app is authorized after 11 while the critical lazy module is held.
  await p.evaluate(()=>dispatchEvent(new Event('focus')));await p.clock.runFor(30100);await absent(p);
  assert.equal(await p.evaluate(()=>window.__dailyReminderMounts),0);
  c.releaseOperability();await p.locator('.unit-operability[data-unit-operability-active="true"]').waitFor();
  await p.getByRole('button',{name:'Reintentar comunicación (1)',exact:true}).waitFor();
  await p.clock.runFor(60100);await absent(p);
  await p.getByRole('button',{name:'Reintentar comunicación (1)',exact:true}).click();
  await p.getByText('No se ha confirmado la comunicación.',{exact:false}).waitFor();await absent(p);
  assert.equal(await p.evaluate(key=>localStorage.getItem(key),key),original);
  assert.equal(await p.evaluate(()=>window.__dailyReminderMounts),0);
  assert.equal(await p.evaluate(()=>window.__rpcCalls.filter(call=>call.name==='start_my_unit_inoperability_v2').length),1);
  // Closing and reopening also preserves the same pending operation and priority.
  await p.close();const reopened=await c.open();await reopened.locator('.unit-operability[data-unit-operability-active="true"]').waitFor();await reopened.clock.runFor(30100);await absent(reopened);
  assert.equal(await reopened.evaluate(key=>localStorage.getItem(key),key),original);
  assert.equal(await reopened.evaluate(()=>window.__dailyReminderMounts),0);
  pass('Actual main: slow operability lazy load defers reminder; offline pending communication and retry survive module release and reopen without any reminder flash');await c.close();
 }
 assert.deepEqual(errors,[]);assert.equal(external,0);console.log(JSON.stringify({checks,externalRequests:external,pageErrors:errors,productionWrites:0}));
}catch(e){console.error(e);throw e;}finally{await browser.close();await server.close();}
