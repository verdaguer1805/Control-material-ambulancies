// Real main.jsx with mocked transport; all non-local requests blocked.
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {createServer} from 'vite';
import {chromium} from 'file:///C:/Users/canpi/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const server=await createServer({root,configFile:false,optimizeDeps:{entries:['index.html']},server:{host:'127.0.0.1',port:0,watch:null},logLevel:'error'});
await server.listen();const base=`http://127.0.0.1:${server.httpServer.address().port}`;
const browser=await chromium.launch({headless:true,channel:'msedge'});
const lot='Lot 5 · Girona - Alt Maresme';let external=0,checks=0;const errors=[];
const pass=s=>{checks++;console.log('PASS',s);};
async function setup(unit='G450',initialAuthHold=false) {
 const context=await browser.newContext({viewport:{width:390,height:844},timezoneId:'Europe/Madrid',serviceWorkers:'block'});
 context.setDefaultTimeout(12000);
 await context.route('**/*',route=>{
  const url=new URL(route.request().url());
  if(url.origin!==base){external++;return route.abort();}
  if(/^\/src\/supabase(?:\.js)?$/.test(url.pathname))return route.fulfill({contentType:'application/javascript',body:`
   export const hasSupabaseConnection=async()=>true;
   export const ensureAnonymousSession=()=>window.__ensureSession();
   export const supabase={rpc:(name,args)=>{const p=window.__rpc(name,args);p.abortSignal=signal=>{window.__signals.push(signal);return p;};return p;},
    from:()=>{const target={then:r=>Promise.resolve({data:[],error:null}).then(r)};return new Proxy(target,{get:(o,k)=>k==='then'?o.then:()=>new Proxy(o,{get:(x,key)=>key==='then'?x.then:()=>x})});}};
  `});
  return route.continue();
 });
 await context.addInitScript(({unit,lot,initialAuthHold})=>{
  if(!localStorage.getItem('consumption-test-seeded')){
   localStorage.setItem('consumption-test-seeded','1');localStorage.setItem('cma_unit',unit);localStorage.setItem('cma_lot',lot);localStorage.setItem('cma_shift_start','07:00');
   localStorage.setItem('cma_unit_checklist_v1',JSON.stringify({unit,lot,zone:'Olot',service:'TSU',checklist:'SVB',shift:'07:00'}));
  }
  window.__mode='ok';window.__authMode=initialAuthHold?'hold':'ok';window.__signals=[];window.__calls=[];window.__late=[];
  window.__ensureSession=()=>window.__authMode==='hold'?new Promise(resolve=>window.__lateAuth=resolve):Promise.resolve({user:{id:'local-only'},access_token:'local-only'});
  window.__rpc=(name,args)=>{
   window.__calls.push({name,args});
   if(name==='get_device_authorization')return Promise.resolve({data:{authorized:true,enforcement_enabled:true,unit:unit==='SUPERVISOR_OLOT'?'Material Supervisor · Olot':unit,lot,current_version:1,device_version:1},error:null});
   if(name==='get_material_configuration')return Promise.resolve({data:[],error:null});
   if(name==='save_guard_consumption'){
    if(window.__mode==='down')return Promise.resolve({error:{message:'unavailable'},status:503});
    // Model a server commit with a lost response. SQL idempotency is tested separately.
    const key='server-total:'+unit+':'+args.p_incident_code;localStorage.setItem(key,JSON.stringify(args.p_materials));
    if(window.__mode==='hold')return new Promise(resolve=>window.__late.push(resolve));
   }
   if(name==='recover_guard_consumption'&&window.__mode==='hold')return new Promise(resolve=>window.__late.push(resolve));
   return Promise.resolve({data:null,error:null,status:200});
  };
 },{unit,lot,initialAuthHold});
 const open=async()=>{
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
  await page.clock.install({time:new Date('2026-12-02T08:00:00Z')});await page.clock.setFixedTime(new Date('2026-12-02T08:00:00Z'));
  await page.goto(base+'/',{waitUntil:'domcontentloaded'});
  if(initialAuthHold)await page.getByRole('button',{name:'Guardar consumo',exact:true}).waitFor();
  else await page.getByText('Dispositivo autorizado',{exact:true}).waitFor();return page;
 };
 return {context,open,page:await open()};
}
const records=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('cma_records')||'[]'));
const choose=async p=>{await p.getByPlaceholder('Escribe el nombre del material...').fill('Gasas 20x20');const row=p.locator('.material').filter({hasText:'Gasas 20x20'});await row.getByRole('button',{name:'+',exact:true}).click();return row;};
const send=async(p,supervisor=false)=>{await p.getByRole('button',{name:'Guardar consumo',exact:true}).click();if(supervisor)await p.getByRole('button',{name:'Confirmar envío',exact:true}).click();};
const clearNotice=async p=>{await p.clock.runFor(7100);};
try {
 for(const unit of ['G450','SUPERVISOR_OLOT']){
  const c=await setup(unit),supervisor=unit.startsWith('SUPERVISOR');let p=c.page;
  await choose(p);await p.evaluate(()=>window.__mode='hold');await send(p,supervisor);
  await p.waitForFunction(()=>window.__late.length===1);
  await p.clock.runFor(20100);
  await p.getByText('No se ha recibido confirmación.',{exact:false}).waitFor();
  const before=await records(p);assert.equal(before[0].synced,false);
  const original=await p.evaluate(()=>window.__calls.find(c=>c.name==='save_guard_consumption').args);
  assert.ok(await p.evaluate(()=>window.__signals.some(s=>s.aborted)));
  await p.evaluate(()=>window.__late.forEach(resolve=>resolve({data:'saved',error:null,status:200})));
  await p.clock.runFor(100);assert.deepEqual(await records(p),before);
  await p.close();p=await c.open();assert.deepEqual(await records(p),before);
  await p.evaluate(()=>window.__mode='down');await p.getByRole('button',{name:'Sincronizar pendientes (1)',exact:true}).click();
  await p.getByText('No se ha recibido confirmación.',{exact:false}).waitFor();
  assert.equal(await p.getByRole('button',{name:'Sincronizar pendientes (1)',exact:true}).isEnabled(),true);
  await clearNotice(p);await p.clock.runFor(60100);
  assert.equal(await p.evaluate(()=>window.__calls.filter(c=>c.name==='save_guard_consumption').length),1);
  await p.evaluate(()=>window.__mode='ok');await p.getByRole('button',{name:'Sincronizar pendientes (1)',exact:true}).click();
  await p.waitForFunction(()=>JSON.parse(localStorage.getItem('cma_records'))[0].synced);
  const sent=await p.evaluate(()=>window.__calls.filter(c=>c.name==='save_guard_consumption').map(c=>c.args));
  assert.deepEqual(sent,[original,original]);assert.equal((await records(p))[0].entries.length,1);
  await clearNotice(p);const row=await choose(p);assert.equal(await row.locator('.qty').innerText(),supervisor?'1':'2');
  pass(`${unit}: timeout, late response ignored, close/reopen, 503, no polling, retry same payload, controls usable`);
  await c.context.close();
 }
 {
  const c=await setup(),p=c.page;await choose(p);await p.evaluate(()=>window.__authMode='hold');await send(p);
  await p.clock.runFor(20100);await p.getByText('No se ha recibido confirmación.',{exact:false}).waitFor();
  assert.equal(await p.evaluate(()=>window.__calls.filter(c=>c.name==='save_guard_consumption').length),0);
  await p.evaluate(()=>{window.__authMode='ok';window.__lateAuth({user:{id:'local-only'}});});await clearNotice(p);
  assert.equal(await p.evaluate(()=>window.__calls.filter(c=>c.name==='save_guard_consumption').length),0);
  await p.getByRole('button',{name:'Sincronizar pendientes (1)',exact:true}).click();await p.waitForFunction(()=>JSON.parse(localStorage.getItem('cma_records'))[0].synced);
  pass('Authentication hang: durable queue survives; no late write; retry works');await c.context.close();
 }
 {
  const c=await setup(),p=c.page;await choose(p);await p.evaluate(()=>window.__mode='down');await send(p);await clearNotice(p);
  await p.evaluate(()=>{localStorage.setItem('cma_guard_handoff_required_v1','1');window.__mode='hold';});
  const button=p.getByRole('button',{name:'Sincronizar pendientes (1)',exact:true});
  await button.evaluate(node=>{node.click();node.click();});await p.waitForFunction(()=>window.__late.length===1);
  await p.clock.runFor(20100);assert.equal(await p.getByRole('button',{name:'Sincronizar pendientes (1)',exact:true}).isEnabled(),true);
  assert.equal(await p.evaluate(()=>window.__calls.filter(c=>c.name==='recover_guard_consumption').length),1);
  assert.equal((await records(p))[0].synced,false);assert.equal(await p.evaluate(()=>localStorage.getItem('cma_guard_handoff_required_v1')),'1');
  pass('Recovery preflight: double click makes one request, timeout releases lock and retains handoff/pending');await c.context.close();
 }
 {
  const c=await setup('G450',true),p=c.page;const row=await choose(p);await send(p);await p.clock.runFor(20100);
  await p.getByText('No se ha podido comprobar el permiso.',{exact:false}).waitFor();
  assert.equal(await row.locator('.qty').innerText(),'1');assert.equal((await records(p)).length,0);
  assert.equal(await p.getByText('SIMULACIÓN',{exact:true}).count(),0);
  await clearNotice(p);await p.evaluate(()=>{window.__authMode='ok';});await send(p);
  await p.getByText('Dispositivo autorizado',{exact:true}).waitFor();
  await p.waitForFunction(()=>JSON.parse(localStorage.getItem('cma_records'))[0].synced);
  pass('Permission preflight timeout: selected material remains, no false demo/clear; later save succeeds');await c.context.close();
 }
 assert.deepEqual(errors,[]);assert.equal(external,0);
 console.log(JSON.stringify({checks,pageErrors:errors,externalRequests:external,productionWrites:0,backend:'mocked'}));
} finally {await browser.close();await server.close();}
