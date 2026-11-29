import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {mkdir} from 'node:fs/promises';
import {createServer} from 'vite';
import {chromium} from 'file:///C:/Users/canpi/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const server=await createServer({root,configFile:false,optimizeDeps:{entries:['tests/checklist-daily-reminder-fixture.html']},server:{host:'127.0.0.1',port:0},logLevel:'error'});
await server.listen();
const base=`http://127.0.0.1:${server.httpServer.address().port}`;
const browser=await chromium.launch({headless:true,channel:'msedge'});
const artifactDir=fileURLToPath(new URL('../tmp/checklist-daily-reminder/',import.meta.url));
await mkdir(artifactDir,{recursive:true});
const selector='dialog[data-checklist-daily-reminder]';
const at11='2026-11-29T10:00:00Z',before11='2026-11-29T09:59:00Z';
const defaultScope={lot:'Lot 5 · Girona - Alt Maresme',zone:'Olot',unit:'G450',type:'SVB',guardCode:'291126',guardStartedAt:'2026-11-29T06:00:00.000Z'};
let checks=0,externalRequests=0;const errors=[];
const pass=name=>{checks++;console.log('PASS',name);};
const settle=page=>page.waitForTimeout(60);
const absent=async page=>{await settle(page);assert.equal(await page.locator(selector).count(),0);};
const shown=page=>page.locator(selector).waitFor({state:'visible'});
const api=(page,method,arg)=>page.evaluate(({method,arg})=>window.__dailyReminderFixture[method](arg),{method,arg});
const clock=async(page,time)=>{await page.clock.setFixedTime(new Date(time));await api(page,'refresh');await page.evaluate(()=>dispatchEvent(new Event('focus')));};

async function setup({time=at11,config={},blocked=false,bpActive=false,storage={},fault=null}={}){
  const context=await browser.newContext({viewport:{width:390,height:844}});
  context.setDefaultTimeout(5000);
  await context.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.origin!==base){externalRequests++;console.error('BLOCKED external request',url.origin,url.pathname);return route.abort();}
    return route.continue();
  });
  await context.addInitScript(({config,blocked,bpActive,storage,fault})=>{
    window.__dailyReminderInitial={config,blocked,bpActive};
    if(!localStorage.getItem('fixture-seeded')){
      for(const [key,value] of Object.entries(storage))localStorage.setItem(key,typeof value==='string'?value:JSON.stringify(value));
      localStorage.setItem('fixture-seeded','1');
    }
    if(fault==='read')Storage.prototype.getItem=function(){throw new Error('Storage denied');};
    if(fault==='property')Object.defineProperty(window,'localStorage',{get(){throw new Error('Storage denied');}});
    if(fault==='write'){
      const original=Storage.prototype.setItem;
      Storage.prototype.setItem=function(key,value){if(key==='cma_daily_checklist_acknowledged_v1')throw new Error('QuotaExceededError');return original.call(this,key,value);};
    }
    if(fault==='showModal-missing')HTMLDialogElement.prototype.showModal=undefined;
    if(fault==='showModal-throws')HTMLDialogElement.prototype.showModal=function(){throw new Error('Dialog unavailable');};
  },{config,blocked,bpActive,storage,fault});
  async function open(openTime=time){
    const page=await context.newPage();await page.clock.install({time:new Date(openTime)});
    await page.clock.setFixedTime(new Date(openTime));
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(base+'/tests/checklist-daily-reminder-fixture.html',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>Boolean(window.__dailyReminderFixture));return page;
  }
  return {context,page:await open(),open,close:()=>context.close()};
}

try{
  {
    const c=await setup({time:before11,storage:{'fixture-consumption-draft':'7'}});let p=c.page;
    await absent(p);await p.locator('#fixture-quantity').fill('12');
    await clock(p,at11);await absent(p); // Never interrupt an active quantity edit.
    await p.getByRole('button',{name:'Comprobar pantalla'}).click();await shown(p);
    const dialog=p.locator(selector);
    assert.equal(await dialog.innerText(),'Recuerda completar y ENVIAR el checklist de esta guardia.\n\nAceptar');
    assert.equal(await dialog.locator('strong').innerText(),'ENVIAR');assert.equal(await dialog.getByRole('button').count(),1);
    assert.equal(await dialog.evaluate(node=>getComputedStyle(node).backgroundColor),'rgb(255, 220, 69)');
    const box=await dialog.boundingBox();assert(box.width<=358&&box.x>=15&&box.y>100&&box.y+box.height<844);
    await p.screenshot({path:artifactDir+'/mobile-390x844.png'});
    await dialog.getByRole('button',{name:'Aceptar',exact:true}).click();await absent(p);
    assert.equal(await p.locator('#fixture-quantity').inputValue(),'12');
    assert.equal(await p.evaluate(()=>localStorage.getItem('fixture-consumption-draft')),'12');
    await p.reload();await p.waitForFunction(()=>Boolean(window.__dailyReminderFixture));await absent(p);
    await p.close();p=await c.open();await absent(p);
    await clock(p,'2026-11-30T09:59:00Z');await absent(p);
    await clock(p,'2026-11-30T10:00:00Z');await shown(p);
    pass('11:00 Madrid threshold, input deferral, one button, unchanged consumption, acknowledgement survives reload/close and next guard reminds');await c.close();
  }
  for(const [checklist,unit,zone,lot] of [['SVB 4x4','G452','Olot','Lot 5 · Girona - Alt Maresme'],['Polivalente','BP50','Blanes','Lot 5 · Girona - Alt Maresme'],['SVB','G999','Other zone','Other lot']]){
    const c=await setup({config:{checklist,unit,zone,lot}});await shown(c.page);
    await c.page.getByRole('button',{name:'Aceptar',exact:true}).click();await absent(c.page);
    pass(`Eligible TSU ${checklist}, ${lot}/${zone}`);await c.close();
  }
  for(const config of [{service:'TSNU',checklist:'T'},{checklist:'Logística'},{unit:'SUPERVISOR_Olot'},{authorized:false},{role:'auditor'},{role:'admin'}]){
    const c=await setup({config});await absent(c.page);await c.page.getByRole('button',{name:'Comprobar pantalla'}).click();
    assert.equal(await c.page.getByLabel('Acciones de prueba').innerText(),'1');
    pass('Ineligible/unauthorized profile remains usable: '+JSON.stringify(config));await c.close();
  }
  {
    const c=await setup({blocked:true}),p=c.page;
    await absent(p);await api(p,'setBusy',true);await api(p,'setBlocked',false);await absent(p);
    await api(p,'setBusy',false);await shown(p);
    await api(p,'native',true);await p.getByRole('dialog',{name:'Confirmación prioritaria'}).waitFor();await absent(p);
    await p.getByRole('button',{name:'Cerrar confirmación'}).click();await shown(p);
    await api(p,'custom',true);await p.getByRole('dialog',{name:'Incidencia prioritaria'}).waitFor();await absent(p);
    await p.getByRole('button',{name:'Cerrar incidencia'}).click();await shown(p);
    await api(p,'setBpActive',true);await absent(p);await api(p,'setBpActive',false);await shown(p);
    await p.getByRole('button',{name:'Aceptar',exact:true}).click();await absent(p);
    pass('Busy save, native/custom blocker, BP active review defer/close reminder without acknowledgement or deadlock');await c.close();
  }
  {
    const c=await setup(),p=c.page;await shown(p);
    await api(p,'configure',{service:'TSNU',checklist:'T'});await absent(p);
    await api(p,'configure',{service:'TSU',checklist:'SVB',zone:'Girona'});await shown(p);
    await p.getByRole('button',{name:'Aceptar',exact:true}).click();await absent(p);
    await api(p,'configure',{zone:'Olot'});await shown(p);
    pass('Context change while open removes stale reminder and does not acknowledge another zone');await c.close();
  }
  {
    const c=await setup({time:before11}),p=c.page;await c.context.setOffline(true);
    await clock(p,at11);await shown(p);
    await p.evaluate(()=>{Object.defineProperty(document,'visibilityState',{configurable:true,value:'hidden'});document.dispatchEvent(new Event('visibilitychange'));});await absent(p);
    await p.evaluate(()=>{Object.defineProperty(document,'visibilityState',{configurable:true,value:'visible'});document.dispatchEvent(new Event('visibilitychange'));});await shown(p);
    await p.evaluate(()=>{Object.defineProperty(document,'visibilityState',{configurable:true,value:'hidden'});dispatchEvent(new Event('pagehide'));});await absent(p);
    await p.evaluate(()=>{Object.defineProperty(document,'visibilityState',{configurable:true,value:'visible'});dispatchEvent(new Event('pageshow'));});await shown(p);
    // BFCache event ordering can deliver pagehide before visibility updates.
    await p.evaluate(()=>{dispatchEvent(new Event('pagehide'));dispatchEvent(new Event('focus'));});
    await api(p,'refresh');await absent(p);
    await p.evaluate(()=>dispatchEvent(new Event('pageshow')));await shown(p);
    await p.getByRole('button',{name:'Aceptar',exact:true}).click();await absent(p);
    pass('Offline reminder, visibility/pagehide/pageshow and visible-page BFCache ordering preserve acknowledgement opportunity');await c.close();
  }
  {
    const storage={
      'cma_svb_checklist_context_v1':{...defaultScope,checklist:'SVB'},
      'cma_svb_submitted_v1:G450:291126:5439':'2026-11-29T09:00:00Z',
    };
    const c=await setup({storage}),p=c.page;await absent(p);
    await api(p,'configure',{zone:'Girona'});await absent(p);
    await clock(p,'2026-11-30T10:00:00Z');await shown(p);
    pass('Legacy SVB marker suppresses uncertain old guard without claiming cross-zone receipt; new guard still reminds');await c.close();
  }
  for(const confirmed of [false,true]){
    const draft={...defaultScope,type:undefined,unit:'BP50',vehicle:'5132',answers:{item:'ok'},notes:{},...(confirmed?{confirmedAt:'2026-11-29T09:30:00Z'}:{})};
    const key='cma_bp_review_v1:'+JSON.stringify([draft.lot,draft.zone,draft.unit,draft.guardCode,draft.vehicle]);
    const c=await setup({config:{unit:'BP50',checklist:'Polivalente'},storage:{[key]:draft}});
    if(confirmed)await absent(c.page);else await shown(c.page);
    pass(confirmed?'BP server-confirmed draft suppresses reminder':'BP all-green local draft without receipt still reminds');await c.close();
  }
  {
    const c=await setup({blocked:true}),p=c.page;await api(p,'failedSend');await api(p,'setBlocked',false);
    await p.getByRole('dialog',{name:'Checklist pendiente de confirmar'}).waitFor();await absent(p);
    await p.getByRole('button',{name:'Entendido',exact:true}).click();await absent(p);
    assert.equal(await api(p,'receipt','2026-11-29T09:00:00Z'),true);await absent(p); // Pending retry takes precedence.
    assert.equal(await api(p,'confirmSend','2026-11-29T10:04:00Z'),true);await absent(p);
    assert.equal(await p.evaluate(()=>Object.keys(localStorage).filter(key=>key.startsWith('cma_checklist_pending_v1:')).length),0);
    await p.reload();await p.waitForFunction(()=>Boolean(window.__dailyReminderFixture));await api(p,'setBlocked',false);await absent(p);
    pass('Failed send uses existing persistent warning; confirmed retry writes scoped receipt, clears pending and prevents extra reminder');await c.close();
  }
  {
    const c=await setup({time:'2026-11-28T10:00:00Z',blocked:true}),p=c.page;await api(p,'failedSend');
    await clock(p,at11);await api(p,'setBlocked',false);await absent(p);
    assert.equal(await p.locator('dialog[open]').count(),1);
    await p.getByRole('button',{name:'Entendido',exact:true}).click();await shown(p);
    assert.equal(await p.locator('dialog[open]').count(),1);
    assert.equal(await p.evaluate(()=>Object.keys(localStorage).filter(key=>key.startsWith('cma_checklist_pending_v1:')).length),1);
    pass('Old-guard pending warning never stacks with daily reminder; current guard remains independent and old data survives');await c.close();
  }
  for(const fault of ['read','property','showModal-missing','showModal-throws']){
    const c=await setup({fault}),p=c.page;await absent(p);await p.getByRole('button',{name:'Comprobar pantalla'}).click();
    assert.equal(await p.getByLabel('Acciones de prueba').innerText(),'1');await absent(p);
    pass('Optional reminder fails safe and app stays clickable: '+fault);await c.close();
  }
  {
    const c=await setup({fault:'write'}),p=c.page;await shown(p);
    await p.getByRole('button',{name:'Aceptar',exact:true}).click();await absent(p);
    for(let i=0;i<3;i++){await p.evaluate(()=>dispatchEvent(new Event('focus')));await api(p,'refresh');}
    await absent(p);await p.getByRole('button',{name:'Comprobar pantalla'}).click();
    assert.equal(await p.getByLabel('Acciones de prueba').innerText(),'1');
    pass('Acknowledgement quota failure dismisses in memory and never loops or blocks the current app');await c.close();
  }
  {
    const c=await setup(),p=c.page;await shown(p);await p.keyboard.press('Escape');await absent(p);
    await p.evaluate(()=>dispatchEvent(new Event('focus')));await absent(p);
    await p.reload();await p.waitForFunction(()=>Boolean(window.__dailyReminderFixture));await absent(p);
    pass('Escape dismisses accessible dialog once without trapping focus or returning after reload');await c.close();
  }
  assert.deepEqual(errors,[]);assert.equal(externalRequests,0);
  console.log(JSON.stringify({checks,externalRequests,productionWrites:0,viewport:'390x844',screenshot:artifactDir+'/mobile-390x844.png'}));
}catch(error){console.error('BROWSER FAILURE',error);console.error({checks,errors,externalRequests});throw error;}
finally{await browser.close();await server.close();}
