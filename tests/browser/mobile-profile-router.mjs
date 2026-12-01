// Actual main.jsx/router with isolated local Supabase transport. No production access.
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {createServer} from 'vite';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'file:///C:/Users/canpi/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs');
const root=fileURLToPath(new URL('../../',import.meta.url));
const server=await createServer({root,configFile:false,optimizeDeps:{entries:['index.html']},server:{host:'127.0.0.1',port:0,watch:null},logLevel:'error'});
await server.listen();const base=`http://127.0.0.1:${server.httpServer.address().port}`;
const browser=await chromium.launch({headless:true,channel:'msedge'});
const lot='Lot 5 · Girona - Alt Maresme',otherLot='Lot 1 · Barcelona',uid='11111111-2222-4333-8444-555555555555';
const roleKey='cma_mobile_role_v1',transitionKey='cma_mobile_profile_transition_v1';
const errors=[];let external=0,passed=0;
const pass=name=>{passed++;console.log('PASS',name);};
const options=[{id:'lot5_olot_central',lot,zone:'Olot',name:'Olot central',kind:'central'},{id:'local-other-central',lot:otherLot,zone:'Other zone',name:'Other central',kind:'central'}];
async function setup({seed={},lostResponse=false,stateUnavailable=false,unit='G450',initialProfile=null,time='2026-12-01T08:30:00Z'}={}){
 const context=await browser.newContext({viewport:{width:390,height:844},timezoneId:'Europe/Madrid'});context.setDefaultTimeout(12000);
 const rpcCalls=[];let role='unit',profile=initialProfile;
 const serverUnit=unit==='SUPERVISOR_OLOT'?'Material Supervisor · Olot':unit;
 const state=()=>({version:1,user_id:uid,role,unit:{active:role==='unit',unit:serverUnit,lot,authorization_version:1,current_version:1},auditor:profile,can_switch_to_auditor:true,snapshot:{version:1,user_id:uid,unit:{unit:serverUnit,lot,active:role==='unit',authorization_version:1},auditor:profile}});
 const rpcHandler=async(_,name,args)=>{
  rpcCalls.push({name,args});
  if(name==='get_device_authorization')return {data:{authorized:role==='unit',enforcement_enabled:true,unit:serverUnit,lot,current_version:1,device_version:1},error:null};
  if(name==='get_my_mobile_profile_state')return stateUnavailable?{data:null,error:{message:'Failed to fetch'}}:{data:state(),error:null};
  if(name==='get_my_auditor_profile')return {data:profile,error:null};
  if(name==='get_auditor_warehouse_options')return {data:options,error:null};
  if(['get_my_auditor_pending_audits','get_my_auditor_material_options','get_material_configuration'].includes(name))return {data:[],error:null};
  if(name==='switch_my_unit_to_auditor'){
   if(args.p_code!=='local-test-code')return {data:null,error:{message:'INVALID_AUDITOR_AUTHORIZATION'}};
   if(lostResponse==='before'){lostResponse=false;return {data:null,error:{message:'Failed to fetch'}};}
   role='auditor';profile={verified:true,active:true,user_id:uid,revision:3,full_name:args.p_full_name,lot:args.p_lot,zone:args.p_zone,warehouse_id:args.p_warehouse_id,warehouse_name:options.find(w=>w.id===args.p_warehouse_id)?.name};
   if(lostResponse){lostResponse=false;return {data:null,error:{message:'Failed to fetch'}};}
   return {data:profile,error:null};
  }
  return {data:null,error:null};
 };
 const routeHandler=route=>{
  const url=new URL(route.request().url());if(url.origin!==base){external++;return route.abort();}
  if(/^\/src\/supabase(?:\.js)?$/.test(url.pathname))return route.fulfill({contentType:'application/javascript',body:`
   export const hasSupabaseConnection=true;
   const session={user:{id:${JSON.stringify(uid)}},access_token:'local-only',refresh_token:'local-only'};
   export const ensureAnonymousSession=async()=>session;
   export const supabase={auth:{getSession:async()=>({data:{session}})},rpc:(name,args)=>{const p=window.__profileTestRpc(name,args);p.abortSignal=()=>p;return p;},
    from:()=>{const result={then:r=>Promise.resolve({data:[],error:null}).then(r)};const proxy=new Proxy(result,{get:(o,k)=>k==='then'?o.then:()=>proxy});return proxy;}};
  `});
  return route.continue();
 };
 const seedInit=({lot,uid,seed,unit})=>{
  Object.defineProperty(navigator,'serviceWorker',{value:{register:async()=>({}),getRegistrations:async()=>[]},configurable:true});
  if(localStorage.getItem('profile-router-seeded'))return;
  localStorage.setItem('profile-router-seeded','true');localStorage.setItem('cma_unit',unit);localStorage.setItem('cma_lot',lot);localStorage.setItem('cma_shift_start','07:00');
  localStorage.setItem('cma_unit_checklist_v1',JSON.stringify({unit,lot,zone:'Olot',service:'TSU',checklist:'SVB',shift:'07:00',supervisor:unit.startsWith('SUPERVISOR_')}));
  localStorage.setItem('cma_svb_vehicle_label_v2:'+unit,'5439');
  localStorage.setItem('cma_authorized_auth_identity_v1',JSON.stringify({unit,userId:uid}));
  localStorage.setItem('profile-protected-history',JSON.stringify({id:'history',answers:{kept:'issue'},notes:{kept:'Preserve'}}));
  for(const [key,value]of Object.entries(seed))localStorage.setItem(key,typeof value==='string'?value:JSON.stringify(value));
 };
 async function open(){
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
  await page.exposeBinding('__profileTestRpc',rpcHandler);
  await page.route('**/*',routeHandler);
  await page.addInitScript(seedInit,{lot,uid,seed,unit});
  await page.clock.install({time:new Date(time)});await page.clock.setFixedTime(new Date(time));
  await page.goto(base+'/',{waitUntil:'domcontentloaded',timeout:15000});return page;
 }
 const page=await open();return {context,page,open,rpcCalls,getRole:()=>role,close:()=>context.close()};
}
async function unitReady(page){await page.getByText('Dispositivo autorizado',{exact:true}).waitFor();}
async function chooseAuditor(page){await page.getByRole('button',{name:'Cambiar unidad',exact:true}).click();await page.getByRole('button',{name:'Cambiar este móvil al perfil Auditor',exact:true}).click();}
async function setupReady(page){await page.getByRole('heading',{name:'Configurar móvil auditor',exact:true}).waitFor();}
async function fillAuditor(page,{targetLot=lot,code='local-test-code'}={}){
 await page.getByLabel('Nombre y apellidos',{exact:true}).fill('Local Test Auditor');
 await page.getByLabel(/^Lote/).selectOption(targetLot);
 await page.getByLabel(/^Zona/).selectOption(targetLot===lot?'Olot':'Other zone');
 await page.getByLabel(/^Almacén de retirada de material/).selectOption(targetLot===lot?'lot5_olot_central':'local-other-central');
 await page.getByLabel('Código del propietario o supervisor de esta zona',{exact:true}).fill(code);
}
const readKeys=(page,keys)=>page.evaluate(keys=>Object.fromEntries(keys.map(k=>[k,localStorage.getItem(k)])),keys);
const mutationCalls=c=>c.rpcCalls.filter(c=>/^(switch_my_unit_to_auditor|authorize_mobile_auditor|activate_device|leave_mobile_auditor)$/.test(c.name));
const consumptionCalls=c=>c.rpcCalls.filter(c=>/save_.*guard_consumption/.test(c.name));
const materialRow=async(page,name)=>{await page.getByPlaceholder('Escribe el nombre del material...').fill(name);return page.locator('.material').filter({hasText:name}).first();};
try{
 {
  const c=await setup();let p=c.page;await unitReady(p);const keys=['cma_unit','cma_lot','cma_unit_checklist_v1','profile-protected-history'];const before=await readKeys(p,keys);
  await chooseAuditor(p);await setupReady(p);assert.equal((await readKeys(p,[roleKey]))[roleKey],null);
  await p.getByRole('button',{name:'Cancelar',exact:true}).click();await unitReady(p);assert.deepEqual(await readKeys(p,keys),before);assert.equal(mutationCalls(c).length,0);
  await chooseAuditor(p);await setupReady(p);await p.close();p=await c.open();await unitReady(p);assert.equal((await readKeys(p,[roleKey]))[roleKey],null);assert.deepEqual(await readKeys(p,keys),before);
  pass('Actual router: cancel or close the provisional setup retains the real unit and does not persist auditor choice');await c.close();
 }
 const pendingCases=[
  ['SVB answers',{'cma_svb_left_wall_mobile_test_v1:G450:011226:5439':{one:'ok'}}],
  ['BP answers',{'cma_bp_review_v1:["local"]':{answers:{one:'ok'},notes:{}}}],
  ['TSNU outbox',{'cma_tsnu_outbox_v1':[{localId:'start-local',type:'start',shiftId:'pending'}]}],
  ['operability communication',{[`cma_unit_operability_v1:${encodeURIComponent(lot)}:G450`]:{lot,unit:'G450',confirmed:null,pending:[{type:'start',id:'local',lot,unit:'G450',vehicle:'5439',reason:'maintenance',hasPatient:false,at:'2026-12-01T08:00:00Z'}]}}],
  ['durable checklist send',{'cma_checklist_pending_v1:local':{id:'pending',type:'SVB'}}],
  ['malformed outbox',{'cma_tsnu_outbox_v1':'{broken'}],
 ];
 for(const [name,seed]of pendingCases){
  const c=await setup({seed});const p=c.page;await unitReady(p);const before=await readKeys(p,Object.keys(seed));await chooseAuditor(p);
  await p.getByText(/antes de cambiar|comprobar los trabajos|comunicaciones de inoperatividad|registros TSNU pendientes|checklist sin confirmar/i).first().waitFor();
  assert.equal(await p.locator('.auditor-mobile').count(),0);assert.equal(mutationCalls(c).length,0);assert.deepEqual(await readKeys(p,Object.keys(seed)),before);assert.equal((await readKeys(p,[roleKey]))[roleKey],null);
  pass(`Actual router pending gate: ${name} blocks role change without altering saved work`);await c.close();
 }
 {
  const c=await setup(),p=c.page;await unitReady(p);await chooseAuditor(p);await setupReady(p);await fillAuditor(p,{targetLot:otherLot,code:'wrong-local'});
  await p.getByRole('button',{name:'Autorizar y confirmar almacén',exact:true}).click();await p.getByRole('heading',{name:'¿Cambiar de unidad a auditor?',exact:true}).waitFor();
  assert.equal(mutationCalls(c).length,0);await p.locator('dialog').getByRole('button',{name:'Cancelar',exact:true}).click();assert.equal(mutationCalls(c).length,0);
  await p.getByRole('button',{name:'Autorizar y confirmar almacén',exact:true}).click();await p.getByRole('button',{name:'Sí, usar como auditor',exact:true}).click();
  await p.getByText(/Código incorrecto|incorrecto o sin permiso/i).first().waitFor();assert.equal(c.getRole(),'unit');
  assert.deepEqual(await readKeys(p,[roleKey,transitionKey,'cma_unit']),{[roleKey]:null,[transitionKey]:null,cma_unit:'G450'});
  await p.locator('dialog').getByRole('button',{name:'Aceptar',exact:true}).click();await p.getByRole('button',{name:'Cancelar',exact:true}).click();await unitReady(p);
  pass('Actual router: explicit unit-switch confirmation can cancel; wrong code preserves prior role and clears only rejected transition marker');await c.close();
 }
 for(const targetLot of [lot,otherLot]){
  const c=await setup({lostResponse:true});let p=c.page;await unitReady(p);const preserved=await readKeys(p,['profile-protected-history','cma_unit_checklist_v1']);
  await chooseAuditor(p);await setupReady(p);await fillAuditor(p,{targetLot});await p.getByRole('button',{name:'Autorizar y confirmar almacén',exact:true}).click();await p.getByRole('button',{name:'Sí, usar como auditor',exact:true}).click();
  await p.getByText(/No se puede confirmar|No se ha podido|conexión|pendiente de comprobar/i).first().waitFor();
  assert.equal(c.getRole(),'auditor');assert.ok((await readKeys(p,[transitionKey]))[transitionKey]);assert.equal((await readKeys(p,[roleKey]))[roleKey],null);
  await p.close();p=await c.open();await p.getByText('Almacén confirmado por el servidor',{exact:false}).waitFor();
  assert.equal((await readKeys(p,[roleKey]))[roleKey],'auditor');assert.equal((await readKeys(p,[transitionKey]))[transitionKey],null);assert.equal((await readKeys(p,['cma_lot'])).cma_lot,targetLot);assert.deepEqual(await readKeys(p,Object.keys(preserved)),preserved);
  await p.close();p=await c.open();await p.getByText('Almacén confirmado por el servidor',{exact:false}).waitFor();assert.equal(await p.getByRole('button',{name:'Cambiar unidad',exact:true}).count(),0);assert.equal(mutationCalls(c).length,1);assert.deepEqual(await readKeys(p,Object.keys(preserved)),preserved);
  pass(`Actual router lost response: ${targetLot===lot?'same':'different'} lot, two cold reopens recover committed role without another mutation or losing history`);await c.close();
 }
 {
  const c=await setup({lostResponse:'before'});let p=c.page;await unitReady(p);const saved=await readKeys(p,['profile-protected-history','cma_unit_checklist_v1']);
  await chooseAuditor(p);await setupReady(p);await fillAuditor(p);await p.getByRole('button',{name:'Autorizar y confirmar almacén',exact:true}).click();await p.getByRole('button',{name:'Sí, usar como auditor',exact:true}).click();
  await p.getByText(/No se puede confirmar|No se ha podido|conexión|pendiente de comprobar/i).first().waitFor();assert.equal(c.getRole(),'unit');assert.ok((await readKeys(p,[transitionKey]))[transitionKey]);
  await p.close();p=await c.open();await setupReady(p);await p.getByRole('button',{name:'Cancelar',exact:true}).click();await unitReady(p);
  assert.equal((await readKeys(p,[transitionKey]))[transitionKey],null);assert.equal((await readKeys(p,[roleKey]))[roleKey],null);assert.deepEqual(await readKeys(p,Object.keys(saved)),saved);assert.equal(mutationCalls(c).length,1);
  await p.close();p=await c.open();await unitReady(p);
  pass('Actual router unknown response without server commit: marker survives reopen, fresh cancellation restores real unit without repeat mutation');await c.close();
 }
 {
  const c=await setup(),p=c.page;await unitReady(p);await chooseAuditor(p);await setupReady(p);await fillAuditor(p);await p.getByRole('button',{name:'Autorizar y confirmar almacén',exact:true}).click();await p.getByRole('heading',{name:'¿Cambiar de unidad a auditor?',exact:true}).waitFor();
  const key='cma_bp_review_v1:appeared-during-dialog';await p.evaluate(key=>localStorage.setItem(key,JSON.stringify({answers:{kept:'ok'},notes:{}})),key);
  await p.getByRole('button',{name:'Sí, usar como auditor',exact:true}).click();await p.getByText(/checklist BP comenzado sin enviar/).waitFor();assert.equal(mutationCalls(c).length,0);assert.ok((await readKeys(p,[key]))[key]);
  pass('Actual router rechecks local pending work immediately after confirmation, before any role mutation');await c.close();
 }
 for(const inactive of [false,true]){
  const initialProfile=inactive?{verified:false,active:false,user_id:uid,revision:3,full_name:'Local Test Auditor',lot,zone:'Olot',warehouse_id:options[0].id,warehouse_name:options[0].name}:null;
  const c=await setup({unit:'G216',initialProfile,seed:{[roleKey]:'auditor',cma_unit:'Auditor · Olot · Local Test Auditor'}});const p=c.page;
  if(inactive)await p.locator('dialog').getByRole('button',{name:'Aceptar',exact:true}).click();else await setupReady(p);
  await p.getByRole('button',{name:'Cancelar',exact:true}).click();await unitReady(p);assert.equal((await readKeys(p,['cma_unit'])).cma_unit,'G216');assert.equal((await readKeys(p,[roleKey]))[roleKey],null);assert.equal(mutationCalls(c).length,0);
  pass(`Actual legacy mixed route: ${inactive?'inactive':'missing'} auditor cancels back to server-confirmed G216, no guessed scope or mutation`);await c.close();
 }
 {
  const c=await setup({unit:'SUPERVISOR_OLOT'});let p=c.page;await unitReady(p);
  await (await materialRow(p,'Gasas 20x20')).getByRole('button',{name:'+',exact:true}).click();await (await materialRow(p,'Empapador')).getByRole('button',{name:'+',exact:true}).click();
  await p.getByRole('button',{name:'Guardar consumo',exact:true}).click();const dialog=p.getByRole('dialog',{name:'Revisar consumo',exact:true});await dialog.waitFor();
  await dialog.getByText('Gasas 20x20',{exact:true}).waitFor();await dialog.getByText('Empapador (unidad)',{exact:true}).waitFor();assert.equal(consumptionCalls(c).length,0);
  await dialog.getByRole('button',{name:'Volver a revisar',exact:true}).click();assert.equal(consumptionCalls(c).length,0);
  await p.getByRole('button',{name:'Guardar consumo',exact:true}).click();await dialog.getByRole('button',{name:'Confirmar envío',exact:true}).click();
  await p.waitForFunction(()=>JSON.parse(localStorage.getItem('cma_records')||'[]').some(row=>row.synced));
  assert.equal(consumptionCalls(c).length,1);assert.deepEqual(consumptionCalls(c)[0].args.p_materials,{'Gasas 20x20':1,Empapador:1});
  assert.equal(await (await materialRow(p,'Gasas 20x20')).locator('.qty').innerText(),'0');
  await p.close();p=await c.open();await unitReady(p);assert.equal(await (await materialRow(p,'Empapador')).locator('.qty').innerText(),'0');assert.equal(consumptionCalls(c).length,1);
  pass('Actual supervisor: preview includes filtered-out selections; cancel sends nothing; confirmation sends once and counters stay zero after reopen');await c.close();
 }
 {
  const unit='SUPERVISOR_OLOT',key=`cma_supervisor_unsent_v1:${encodeURIComponent(lot)}:${unit}`,meta=key.replace('unsent_v1','unsent_meta_v1');
  const queue=[{id:'301126',unit,lot,date:'2026-11-30',time:'10:00',guardOccurredAt:'2026-11-29T23:00:00Z',createdAt:'2026-11-30T09:00:00Z',updatedAt:'2026-11-30T09:00:00Z',entries:[{createdAt:'2026-11-30T09:00:00Z',materials:{'Gasas 20x20':7}}],supervisorPendingBatch:{'Gasas 20x20':7},synced:false,warehouse:'Olot'}];
  const c=await setup({unit,seed:{[key]:{'Gasas 20x20':2},[meta]:{version:1,guardCode:'301126'},cma_records:queue}}),p=c.page;await unitReady(p);
  assert.equal(await (await materialRow(p,'Gasas 20x20')).locator('.qty').innerText(),'2');assert.deepEqual(JSON.parse((await readKeys(p,[key]))[key]),{'Gasas 20x20':2});assert.deepEqual(JSON.parse((await readKeys(p,['cma_records'])).cma_records),queue);
  await p.getByRole('button',{name:'Sincronizar pendientes (1)',exact:true}).click();await p.waitForFunction(()=>JSON.parse(localStorage.getItem('cma_records'))[0].synced);
  assert.deepEqual(consumptionCalls(c)[0].args.p_materials,{'Gasas 20x20':7});assert.equal(await (await materialRow(p,'Gasas 20x20')).locator('.qty').innerText(),'2');
  pass('Actual supervisor: prior-day raw selections remain unchanged and retry of a separate queued batch never clears them');await c.close();
 }
 {
  const c=await setup({unit:'SUPERVISOR_OLOT',time:'2026-12-01T22:59:50Z'}),p=c.page;await unitReady(p);
  await (await materialRow(p,'Gasas 20x20')).getByRole('button',{name:'+',exact:true}).click();
  // Deliberately no focus event or 30s interval: the user clicks immediately after midnight.
  await p.clock.setFixedTime(new Date('2026-12-01T23:00:01Z'));await (await materialRow(p,'Empapador')).getByRole('button',{name:'+',exact:true}).click();
  await p.getByRole('button',{name:'Guardar consumo',exact:true}).click();const dialog=p.getByRole('dialog',{name:'Revisar consumo',exact:true});await dialog.waitFor();
  await dialog.getByText('Gasas 20x20',{exact:true}).waitFor();await dialog.getByText('Empapador (unidad)',{exact:true}).waitFor();await dialog.getByRole('button',{name:'Confirmar envío',exact:true}).click();
  await p.waitForFunction(()=>JSON.parse(localStorage.getItem('cma_records')||'[]').some(row=>row.synced));assert.deepEqual(consumptionCalls(c)[0].args.p_materials,{'Gasas 20x20':1,Empapador:1});assert.equal(consumptionCalls(c)[0].args.p_incident_code,'021226');
  pass('Actual supervisor midnight: selections are NOT reset; centered review shows every retained item before confirming under the new day');await c.close();
 }
 assert.deepEqual(errors,[],'No uncaught actual-app JavaScript errors');assert.equal(external,0,'No external requests permitted');console.log(`${passed} actual-main profile transition groups PASS; no external traffic`);
}catch(error){console.error('PROFILE ROUTER FAILURE',error);throw error;}finally{await browser.close();await server.close();}
