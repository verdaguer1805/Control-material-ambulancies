import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {mkdir} from 'node:fs/promises';
import {createServer} from 'vite';
import {chromium} from 'file:///C:/Users/canpi/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const server=await createServer({root,configFile:false,optimizeDeps:{entries:['tests/checklist-daily-operability-fixture.html']},server:{host:'127.0.0.1',port:0,watch:null},logLevel:'error'});
await server.listen();const base=`http://127.0.0.1:${server.httpServer.address().port}`;
const browser=await chromium.launch({headless:true,channel:'msedge'});
const artifactDir=fileURLToPath(new URL('../tmp/checklist-daily-reminder/',import.meta.url));await mkdir(artifactDir,{recursive:true});
const at11='2026-11-29T10:00:00Z',before11='2026-11-29T09:59:00Z';
const selector='dialog[data-checklist-daily-reminder]',marker='.unit-operability';
const existing={id:'fixture-existing-incident',lot:'Lot 5 · Girona - Alt Maresme',unit:'G450',zone:'Olot',vehicle:'5439',started_at:'2026-11-29T08:30:00Z',reason:'maintenance',has_patient:true,external_incident_id:'ORIGINAL-ID',description:'Descripción original',justification:'Justificación original'};
let checks=0,externalRequests=0,activePage=null;const errors=[];
const pass=name=>{checks++;console.log('PASS',name);};
const api=(p,method,arg)=>p.evaluate(({method,arg})=>window.__operabilityFixture[method](arg),{method,arg});
const reminderAbsent=async p=>{await p.waitForTimeout(80);assert.equal(await p.locator(selector).count(),0);};
const refresh=async p=>{await api(p,'refresh');await p.evaluate(()=>dispatchEvent(new Event('focus')));};
const advance=async p=>{await p.clock.setFixedTime(new Date(at11));await refresh(p);};
const workflowActive=async p=>assert.equal(await p.locator(marker).getAttribute('data-unit-operability-active'),'true');
async function setup({active=null}={}){
  const context=await browser.newContext({viewport:{width:390,height:844}});context.setDefaultTimeout(6000);
  await context.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.origin!==base){externalRequests++;return route.abort();}
    if(/^\/src\/supabase(?:\.js)?$/.test(url.pathname))return route.fulfill({contentType:'application/javascript',body:`export const ensureAnonymousSession=async()=>{throw new Error('REAL_AUTH_FORBIDDEN')};export const supabase={rpc(){throw new Error('REAL_RPC_FORBIDDEN')}};`});
    return route.continue();
  });
  await context.addInitScript(active=>{window.__operabilityInitial={active};if(localStorage.getItem('fixture-consumption-draft')===null)localStorage.setItem('fixture-consumption-draft','9');},active);
  async function open(time=before11){
    const p=await context.newPage();activePage=p;await p.clock.install({time:new Date(time)});await p.clock.setFixedTime(new Date(time));
    p.on('pageerror',e=>errors.push(e.message));await p.goto(base+'/tests/checklist-daily-operability-fixture.html',{waitUntil:'domcontentloaded'});
    await p.waitForFunction(()=>Boolean(window.__operabilityFixture));return p;
  }
  return {context,p:await open(),open,close:()=>context.close()};
}
async function startForm(p){
  await p.getByRole('button',{name:'G450 · Operativa',exact:true}).click();
  await p.getByRole('dialog',{name:'Declarar inoperatividad'}).waitFor();await workflowActive(p);
  await advance(p);await reminderAbsent(p);
  await p.getByRole('button',{name:'Sí, continuar',exact:true}).click();await workflowActive(p);
  await p.getByRole('combobox',{name:/^Motivo/}).selectOption('maintenance');
  await p.getByRole('combobox',{name:/^¿Se ha producido estando activados/}).selectOption('yes');
  await p.getByLabel(/^Descripción de la inoperatividad/).fill('Avería descrita sin perder datos');
  await p.getByLabel(/^Observaciones justificativas/).fill('Unidad detenida y supervisor avisado');
  await refresh(p);await reminderAbsent(p);
}
async function recoverForm(p){
  await p.getByRole('button',{name:'G450 · Inoperativa',exact:true}).click();
  await p.getByRole('dialog',{name:'Recuperar operatividad'}).waitFor();await workflowActive(p);
  await advance(p);await reminderAbsent(p);
  await p.getByRole('button',{name:'Sí, continuar',exact:true}).click();await workflowActive(p);
  await p.getByLabel(/^Resolución y observaciones de recuperación/).fill('Reparación completada; CECOS y supervisor avisados');
  await refresh(p);await reminderAbsent(p);
}
async function eventualAcknowledgement(p){
  await refresh(p);await p.locator(selector).waitFor({state:'visible'});
  assert.equal(await p.locator(selector).getByRole('button').count(),1);
  await p.locator(selector).getByRole('button',{name:'Aceptar',exact:true}).click();await reminderAbsent(p);
  assert.equal(await p.getByLabel('Consumo de gasas').inputValue(),'17');
  assert.equal(await p.evaluate(()=>localStorage.getItem('fixture-consumption-draft')),'17');
  await refresh(p);await reminderAbsent(p);
}

try{
  {
    const c=await setup(),p=c.p;await p.getByRole('button',{name:'G450 · Operativa',exact:true}).waitFor();
    await p.getByLabel('Consumo de gasas').fill('17');await startForm(p);
    await p.getByRole('button',{name:'Confirmar inoperatividad',exact:true}).click();
    const id=p.getByPlaceholder('Introduce el ID del incidente');assert.equal(await id.getAttribute('aria-invalid'),'true');
    assert.equal(await p.locator('#operability-incident-error').innerText(),'Falta completar el número ID del incidente.');
    assert.equal((await api(p,'calls')).filter(c=>c.name.startsWith('start_my')).length,0);
    await reminderAbsent(p);await workflowActive(p);
    assert.equal(await p.getByLabel(/^Descripción de la inoperatividad/).inputValue(),'Avería descrita sin perder datos');
    await p.screenshot({path:artifactDir+'/operability-missing-incident.png'});
    await id.fill('INC-2026-TEST');assert.equal(await id.getAttribute('aria-invalid'),'false');
    pass('Real start confirmation/form and missing incident-ID validation take priority; no reminder or submission and form data retained');
    await api(p,'mode','hold');await p.getByRole('button',{name:'Confirmar inoperatividad',exact:true}).click();
    await p.waitForFunction(()=>window.__operabilityFixture.held()===1);
    assert.equal(await p.locator('dialog.operability-backdrop').count(),0);await workflowActive(p);
    const queued=await api(p,'queue');assert.equal(queued.pending.length,1);
    assert.equal(queued.pending[0].incidentReference,'INC-2026-TEST');assert.equal(queued.pending[0].vehicleIdentity.plate,'TEST123');
    await p.locator(marker).evaluate(el=>{el.style.display='none';});await refresh(p);await reminderAbsent(p);
    await p.locator(marker).evaluate(el=>{el.style.display='';});
    await api(p,'release');await p.getByRole('button',{name:'G450 · Inoperativa',exact:true}).waitFor();
    assert.equal((await api(p,'queue')).pending.length,0);
    await eventualAcknowledgement(p);const state=await api(p,'server');
    assert.equal(state.active.external_incident_id,'INC-2026-TEST');assert.equal(state.active.description,'Avería descrita sin perder datos');
    assert.equal(state.active.justification,'Unidad detenida y supervisor avisado');assert.equal(state.applied.length,1);
    pass('Held start RPC after dialog closes (including hidden marker) blocks reminder until confirmed; acknowledgement preserves incident and consumption');await c.close();
  }
  {
    const c=await setup({active:existing}),p=c.p;await p.getByRole('button',{name:'G450 · Inoperativa',exact:true}).waitFor();
    await p.getByLabel('Consumo de gasas').fill('17');await recoverForm(p);
    await api(p,'mode','hold');await p.getByRole('button',{name:'Confirmar recuperación',exact:true}).click();
    await p.waitForFunction(()=>window.__operabilityFixture.held()===1);await workflowActive(p);
    assert.equal(await p.locator('dialog.operability-backdrop').count(),0);await refresh(p);await reminderAbsent(p);
    assert.equal((await api(p,'queue')).pending[0].resolution,'Reparación completada; CECOS y supervisor avisados');
    await api(p,'release');await p.getByRole('button',{name:'G450 · Operativa',exact:true}).waitFor();
    await eventualAcknowledgement(p);const state=await api(p,'server');assert.equal(state.active,null);assert.equal(state.history.length,1);
    for(const key of Object.keys(existing))assert.deepEqual(state.history[0][key],existing[key]);
    assert.equal(state.history[0].resolution,'Reparación completada; CECOS y supervisor avisados');assert.equal(state.applied.length,1);
    pass('Real return-to-operational confirmation/form/held RPC take priority; original incident and resolution survive eventual reminder');await c.close();
  }
  for(const recovery of [false,true]){
    const c=await setup({active:recovery?existing:null});let p=c.p;
    await p.getByRole('button',{name:recovery?'G450 · Inoperativa':'G450 · Operativa',exact:true}).waitFor();
    await p.getByLabel('Consumo de gasas').fill('17');
    if(recovery)await recoverForm(p);else{await startForm(p);await p.getByPlaceholder('Introduce el ID del incidente').fill('OFFLINE-TEST-ID');}
    await api(p,'mode','offline');await p.getByRole('button',{name:recovery?'Confirmar recuperación':'Confirmar inoperatividad',exact:true}).click();
    await p.getByRole('button',{name:'Reintentar comunicación (1)',exact:true}).waitFor();await workflowActive(p);
    const before=await api(p,'queue');assert.equal(before.pending.length,1);
    await refresh(p);await reminderAbsent(p);await p.close();p=await c.open(at11);
    await p.getByRole('button',{name:'Reintentar comunicación (1)',exact:true}).waitFor();await workflowActive(p);await reminderAbsent(p);
    const reopened=await api(p,'queue');assert.deepEqual(reopened.pending,before.pending);
    await api(p,'mode','online');await p.evaluate(()=>dispatchEvent(new Event('online')));
    await p.getByRole('button',{name:recovery?'G450 · Operativa':'G450 · Inoperativa',exact:true}).waitFor();
    assert.equal((await api(p,'queue')).pending.length,0);await eventualAcknowledgement(p);
    const state=await api(p,'server');assert.equal(state.applied.length,1);
    if(recovery){assert.equal(state.active,null);assert.equal(state.history[0].resolution,before.pending[0].resolution);assert.equal(state.history[0].external_incident_id,'ORIGINAL-ID');}
    else{assert.equal(state.active.external_incident_id,'OFFLINE-TEST-ID');assert.equal(state.active.id,before.pending[0].id);assert.equal(state.active.description,before.pending[0].description);}
    pass(`Offline queued ${recovery?'recovery':'start'} blocks reminder after form closes and app reopens; reconnect confirms same operation once with all data intact`);await c.close();
  }
  assert.deepEqual(errors,[]);assert.equal(externalRequests,0);
  console.log(JSON.stringify({checks,externalRequests,productionWrites:0,realComponent:'UnitOperability',transport:'injected local mock',physicalMobileTested:false}));
}catch(error){console.error('OPERABILITY BROWSER FAILURE',error,{checks,errors,externalRequests});if(activePage&&!activePage.isClosed()){console.error(await activePage.locator('body').innerText());await activePage.screenshot({path:artifactDir+'/operability-failure.png'});}throw error;}
finally{await browser.close();await server.close();}
