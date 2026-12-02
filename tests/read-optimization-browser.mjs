// Actual production React entry, isolated HTTP adapter, no external traffic.
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {createServer} from 'vite';
import {chromium} from 'file:///C:/Users/canpi/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const server=await createServer({root,configFile:false,optimizeDeps:{entries:['index.html']},server:{host:'127.0.0.1',port:0,watch:null},logLevel:'error'});
await server.listen();const base=`http://127.0.0.1:${server.httpServer.address().port}`;
const browser=await chromium.launch({headless:true,channel:'msedge'});
const lot='Lot 5 · Girona - Alt Maresme';let external=0,checks=0,activePage;const errors=[];
const pass=s=>{checks++;console.log('PASS',s);};
async function setup({legacy=false,holdConfig=false}={}){
 const context=await browser.newContext({viewport:{width:390,height:844},timezoneId:'Europe/Madrid',serviceWorkers:'block'});context.setDefaultTimeout(12000);
 await context.route('**/*',route=>{
  const url=new URL(route.request().url());if(url.origin!==base){external++;return route.abort();}
  if(/^\/src\/supabase(?:\.js)?$/.test(url.pathname))return route.fulfill({contentType:'application/javascript',body:`
   export const hasSupabaseConnection=async()=>true;
   export const ensureAnonymousSession=async()=>({user:{id:'local-only'},access_token:'local-only'});
   export const supabase={rpc:(name,args)=>{const p=Promise.resolve(window.__rpc(name,args));p.abortSignal=signal=>p;return p;},
    from:()=>{const t={then:r=>Promise.resolve({data:[],error:null}).then(r)};return new Proxy(t,{get:(o,k)=>k==='then'?o.then:()=>new Proxy(o,{get:(x,key)=>key==='then'?x.then:()=>x})});}};
  `});return route.continue();
 });
 await context.addInitScript(({lot,legacy,holdConfig})=>{
  localStorage.setItem('cma_unit','G450');localStorage.setItem('cma_lot',lot);localStorage.setItem('cma_shift_start','07:00');
  localStorage.setItem('cma_unit_checklist_v1',JSON.stringify({unit:'G450',lot,zone:'Olot',service:'TSU',checklist:'SVB',shift:'07:00'}));
  window.__calls=[];window.__active=null;window.__rows=[{material:'Gasas 20x20',unit_visible:true}];window.__holdCatalog=false;window.__holdConfig=holdConfig;window.__writeDown=false;
  window.__rpc=(name,args)=>{
   window.__calls.push({name,args});
   const state={verified:true,lot,unit:'G450',zone:'Olot',active:window.__active};
   if(name==='get_device_authorization')return {data:{authorized:true,enforcement_enabled:true,unit:'G450',lot,current_version:1,device_version:1},error:null};
   if(name==='get_material_configuration'){
    if(window.__holdConfig)return new Promise(resolve=>window.__releaseConfig=()=>{window.__holdConfig=false;resolve({data:window.__rows,error:null});});
    return {data:window.__rows,error:null};
   }
   if(name==='get_my_unit_operability_status')return legacy?{error:{code:'PGRST202',message:'Could not find the function get_my_unit_operability_status'}}:{data:state,error:null};
   if(name==='get_my_unit_operability'){
    const snapshot={...state,vehicles:[{vehicle:'5439'}]};
    if(window.__holdCatalog)return new Promise(resolve=>window.__releaseCatalog=()=>{window.__holdCatalog=false;resolve({data:snapshot,error:null});});
    return {data:snapshot,error:null};
   }
   if(name==='get_my_operability_vehicle')return {data:{verified:true,lot,vehicle:args.p_vehicle,plate:'LOCAL_ONLY'},error:null};
   if(name==='start_my_unit_inoperability_v2'){
    if(window.__writeDown)return {error:{message:'Failed to fetch'},status:0};
    window.__active={id:args.p_id,lot,unit:'G450',vehicle:args.p_vehicle,started_at:args.p_started_at};
    return {data:{...state,active:window.__active,vehicles:[{vehicle:'5439'}]},error:null};
   }
   return {data:null,error:null};
  };
 },{lot,legacy,holdConfig});
 const page=await context.newPage();activePage=page;page.on('pageerror',e=>errors.push(e.message));
 await page.clock.install({time:new Date('2026-12-02T08:00:00Z')});await page.clock.setFixedTime(new Date('2026-12-02T08:00:00Z'));
 await page.goto(base+'/',{waitUntil:'domcontentloaded'});await page.getByText('Dispositivo autorizado',{exact:true}).waitFor();await page.getByRole('button',{name:'G450 · Operativa',exact:true}).waitFor();
 return {page,context};
}
const count=(p,name)=>p.evaluate(name=>window.__calls.filter(c=>c.name===name).length,name);
const burst=p=>p.evaluate(()=>{for(let i=0;i<10;i++){dispatchEvent(new Event('focus'));document.dispatchEvent(new Event('visibilitychange'));}});
const clock=async(p,time,ms=60100)=>{await p.clock.setFixedTime(new Date(time));await p.clock.runFor(ms);};
const begin=async p=>{await p.getByRole('button',{name:'G450 · Operativa',exact:true}).click();await p.getByRole('button',{name:'Sí, continuar',exact:true}).click();};
const fill=async p=>{await p.getByLabel('Vehículo que lleva la unidad',{exact:true}).fill('5439');await p.getByRole('combobox',{name:/^Motivo/}).selectOption('maintenance');await p.getByRole('combobox',{name:/^¿Se ha producido estando activados/}).selectOption('no');await p.getByLabel(/^Descripción de la inoperatividad/).fill('Prueba local');await p.clock.runFor(100);};
try{
 {
  const {page:p,context}=await setup({holdConfig:true});await burst(p);
  assert.equal(await count(p,'get_material_configuration'),1);assert.equal(await count(p,'get_my_unit_operability_status'),1);
  assert.equal(await count(p,'get_my_unit_operability'),0);
  await p.evaluate(()=>window.__releaseConfig());await p.waitForFunction(()=>localStorage.getItem('cma_material_visibility_v2'));
  await burst(p);assert.equal(await count(p,'get_material_configuration'),1);
  await p.evaluate(()=>window.__rows=[{material:'Gasas 20x20',unit_visible:false}]);
  await clock(p,'2026-12-02T08:06:00Z');
  await p.waitForFunction(()=>JSON.parse(localStorage.getItem('cma_material_visibility_v2'))['Lot 5 · Girona - Alt Maresme::Olot']['Gasas 20x20']===false);
  assert.equal(await count(p,'get_material_configuration'),2);assert.equal(await count(p,'get_my_unit_operability'),0);
  const reads=await p.evaluate(()=>window.__calls.length);
  await p.evaluate(()=>Object.defineProperty(document,'hidden',{configurable:true,get:()=>true}));
  await clock(p,'2026-12-02T08:15:00Z',300100);await burst(p);assert.equal(await p.evaluate(()=>window.__calls.length),reads);
  await p.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>false});Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>false});dispatchEvent(new Event('offline'));});
  await clock(p,'2026-12-02T08:21:00Z');await burst(p);assert.equal(await p.evaluate(()=>window.__calls.length),reads);
  await p.evaluate(()=>{Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>true});dispatchEvent(new Event('online'));});
  await p.waitForFunction(()=>window.__calls.filter(c=>c.name==='get_material_configuration').length===3);
  await p.getByRole('button',{name:'G450 · Operativa',exact:true}).waitFor();
  pass('Actual main: coalesced focus/visibility, refreshed configuration, no idle hidden/offline reads, online recovery');await context.close();
 }
 {
  const {page:p,context}=await setup();await p.evaluate(()=>window.__holdCatalog=true);await begin(p);await fill(p);
  await p.waitForFunction(()=>Boolean(window.__releaseCatalog));assert.equal(await count(p,'get_my_unit_operability'),1);
  await p.getByRole('button',{name:'Confirmar inoperatividad',exact:true}).click();await p.getByRole('button',{name:'G450 · Inoperativa',exact:true}).waitFor();
  await p.evaluate(()=>window.__releaseCatalog());await p.clock.runFor(100);
  await p.getByRole('button',{name:'G450 · Inoperativa',exact:true}).waitFor();
  assert.equal(await count(p,'start_my_unit_inoperability_v2'),1);
  const record=await p.evaluate(lot=>JSON.parse(localStorage.getItem(`cma_unit_operability_v1:${encodeURIComponent(lot)}:G450`)),lot);
  assert.equal(record.pending.length,0);assert.ok(record.confirmed.active.id);
  pass('Slow on-demand vehicle catalog cannot replace a newly confirmed inoperability');await context.close();
 }
 {
  const {page:p,context}=await setup();await begin(p);await fill(p);await p.evaluate(()=>window.__writeDown=true);
  await p.getByRole('button',{name:'Confirmar inoperatividad',exact:true}).click();await p.getByRole('button',{name:'Reintentar comunicación (1)',exact:true}).waitFor();
  const op=await p.evaluate(()=>window.__calls.find(c=>c.name==='start_my_unit_inoperability_v2').args.p_id);
  await p.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});window.__writeDown=false;dispatchEvent(new Event('online'));});
  await p.waitForFunction(()=>window.__calls.filter(c=>c.name==='start_my_unit_inoperability_v2').length===2);
  await p.getByRole('button',{name:'G450 · Inoperativa',exact:true}).waitFor();
  assert.deepEqual(await p.evaluate(()=>window.__calls.filter(c=>c.name==='start_my_unit_inoperability_v2').map(c=>c.args.p_id)),[op,op]);
  pass('Critical pending communication retries in background on online with the same operation ID');await context.close();
 }
 {
  const {page:p,context}=await setup({legacy:true});assert.equal(await count(p,'get_my_unit_operability_status'),1);assert.equal(await count(p,'get_my_unit_operability'),1);
  await clock(p,'2026-12-02T08:01:00Z');await p.getByRole('button',{name:'G450 · Operativa',exact:true}).waitFor();
  assert.equal(await count(p,'get_my_unit_operability_status'),1);assert.equal(await count(p,'get_my_unit_operability'),2);
  pass('Old database remains usable without the new SQL; missing RPC is probed only once');await context.close();
 }
 assert.deepEqual(errors,[]);assert.equal(external,0);console.log(JSON.stringify({checks,externalRequests:external,pageErrors:errors,productionWrites:0}));
}catch(error){if(activePage&&!activePage.isClosed())console.error(await activePage.evaluate(()=>({calls:window.__calls,dialog:document.querySelector('dialog')?.innerText,records:localStorage.getItem('cma_unit_operability_v1:Lot%205%20%C2%B7%20Girona%20-%20Alt%20Maresme:G450')})));throw error;
}finally{await browser.close();await server.close();}
