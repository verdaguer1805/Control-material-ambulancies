// Actual main.jsx with an isolated in-memory Supabase adapter. Never contacts production.
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {mkdir} from 'node:fs/promises';
import {createServer} from 'vite';
import {chromium} from 'file:///C:/Users/canpi/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs';
import {WAREHOUSE_DEPLOYMENTS,getWarehouseScope} from '../src/warehouse-config.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
// Freeze the test source; release copies under tmp/ must not trigger OneDrive watcher locks/HMR.
const server=await createServer({root,configFile:false,optimizeDeps:{entries:['index.html']},server:{host:'127.0.0.1',port:0,watch:null},logLevel:'error'});
await server.listen();const base=`http://127.0.0.1:${server.httpServer.address().port}`;
const browser=await chromium.launch({headless:true,channel:'msedge'});
const scopes=WAREHOUSE_DEPLOYMENTS.map(config=>getWarehouseScope(config.lot,config.zone));
const material='Gasas 20x20',lot=scopes[0].lot;
const allowedWrites=['set_inventory_minimums_optimistic','set_safety_percentages_optimistic'];
let checks=0,externalRequests=0,activePage=null;const errors=[];
const pass=name=>{checks++;console.log('PASS',name);};
const artifactDir=fileURLToPath(new URL('../tmp/supervisor-minimums/',import.meta.url));await mkdir(artifactDir,{recursive:true});

async function setup(access){
  console.log('SETUP',JSON.stringify(access));
  const context=await browser.newContext({viewport:{width:1100,height:900},timezoneId:'Europe/Madrid',serviceWorkers:'block'});
  context.setDefaultTimeout(10000);
  await context.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.origin!==base){externalRequests++;return route.abort();}
    if(/^\/src\/supabase(?:\.js)?$/.test(url.pathname))return route.fulfill({contentType:'application/javascript',body:`
      export const hasSupabaseConnection=true;
      export const ensureAnonymousSession=async()=>({user:{id:'local-minimums-test'},access_token:'local-only'});
      export const supabase={
        rpc:(name,args)=>{const promise=Promise.resolve(window.__minimumRpc(name,args));promise.abortSignal=()=>promise;return promise;},
        from:(table)=>{const query={table,filters:[]};const builder=new Proxy({}, {get:(_,method)=>{
          if(method==='then')return (resolve,reject)=>Promise.resolve(window.__minimumQuery(query)).then(resolve,reject);
          return (...args)=>{if(method==='eq')query.filters.push(args);else if(method==='select')query.columns=args[0];else if(['insert','update','delete','upsert'].includes(method))throw new Error('DIRECT_WRITE_FORBIDDEN:'+table);return builder;};
        }});return builder;}
      };
    `});
    return route.continue();
  });
  await context.addInitScript(({access,scopes,material})=>{
    window.__minimumCalls=[];window.__minimumQueries=[];window.__minimumFailure=null;
    window.__minimumDb=Object.fromEntries(scopes.flatMap(scope=>scope.warehouses.map(warehouse=>[warehouse.id,{
      warehouse_id:warehouse.id,material,quantity:55,minimum_quantity:warehouse.kind==='central'?13:4,
      minimum_base_quantity:warehouse.kind==='central'?10:4,safety_percentage:30,pending_replenishment:0,
    }])));
    window.__minimumInitialQuantities=Object.fromEntries(Object.entries(window.__minimumDb).map(([id,row])=>[id,row.quantity]));
    window.__minimumQuery=query=>{
      window.__minimumQueries.push(structuredClone(query));
      if(query.table==='warehouse_inventory'){
        const id=query.filters.find(([field])=>field==='warehouse_id')?.[1];
        if(!id)throw new Error('UNSCOPED_INVENTORY_READ');
        return {data:window.__minimumDb[id]?[structuredClone(window.__minimumDb[id])]:[],error:null};
      }
      return {data:[],error:null};
    };
    window.__minimumRpc=(name,args)=>{
      window.__minimumCalls.push({name,args:structuredClone(args)});
      if(name==='open_admin_access_session')return {data:{authorized:true,...access},error:null};
      if(name==='get_material_configuration')return {data:[],error:null};
      if(['set_inventory_minimums_optimistic','set_safety_percentages_optimistic'].includes(name)){
        if(window.__minimumFailure)return {data:null,error:{message:window.__minimumFailure}};
        const scope=scopes.find(scope=>scope.warehouseIds.includes(args.p_warehouse_id));
        const authorized=['owner','logistics'].includes(access.role)||access.role==='supervisor'&&scope?.zone===access.zone&&(!access.lot||scope.lot===access.lot);
        if(!authorized)return {data:null,error:{message:'ADMIN_MINIMUM_ACCESS_DENIED'}};
        const row=window.__minimumDb[args.p_warehouse_id];if(!row)throw new Error('UNKNOWN_WAREHOUSE');
        const key=name==='set_safety_percentages_optimistic'?'safety_percentage':'minimum_quantity';
        if(Object.keys(args.p_items).length!==1||Object.keys(args.p_items)[0]!==material)throw new Error('UNEXPECTED_MINIMUM_PAYLOAD');
        if(row[key]!==args.p_expected[material])return {data:null,error:{message:'INVENTORY_CONFLICT'}};
        row[key]=args.p_items[material];
        if(key==='safety_percentage')row.minimum_quantity=Math.ceil(row.minimum_base_quantity*(1+row[key]/100));
        return {data:true,error:null};
      }
      if(/^(set_|apply_|save_|start_|close_|register_|replenish|transfer)/.test(name))throw new Error('UNEXPECTED_WRITE_RPC:'+name);
      return {data:[],error:null};
    };
  },{access,scopes,material});
  console.log('Creating admin page');
  const p=await context.newPage();activePage=p;
  console.log('Navigating to actual main');
  p.on('pageerror',error=>errors.push(error.message));
  await p.goto(base+'/#admin',{waitUntil:'domcontentloaded'});
  console.log('Main loaded');
  await p.locator('input[name="admin-access-code"]').fill('local-fixture');
  await p.getByRole('button',{name:'Entrar',exact:true}).click();await p.getByRole('heading',{name:'Panel de administración',exact:true}).waitFor();
  console.log('Admin session ready');
  return {context,p,close:()=>context.close()};
}
const calls=p=>p.evaluate(()=>window.__minimumCalls.filter(call=>['set_inventory_minimums_optimistic','set_safety_percentages_optimistic'].includes(call.name)));
async function clearNotice(p){await p.locator('.app-notice-backdrop').waitFor({state:'detached'});}
async function openStock(p,zone){
  console.log('Opening stock',zone);
  await p.getByRole('button',{name:'STOCK',exact:true}).click();
  const choices=p.locator('.stock-demo-scope select').nth(1);
  await p.waitForFunction(()=>!document.querySelector('.stock-demo-scope select:nth-of-type(1)')?.disabled);
  await p.getByRole('button',{name:'Actualizar stock',exact:true}).waitFor();
  if(await choices.inputValue()!==zone){await choices.selectOption(zone);await p.getByRole('button',{name:'Actualizar stock',exact:true}).waitFor();}
  return choices;
}
async function chooseWarehouse(p,label){
  console.log('Choosing warehouse',label);
  await clearNotice(p);await p.locator('.stock-demo-subtitle select').selectOption(label);
  await p.getByRole('button',{name:'Editar mínimos',exact:true}).waitFor();
  await p.waitForFunction(()=>!document.querySelector('.stock-minimum-button')?.disabled);
}
async function openEditor(p){
  console.log('Opening minimum editor');
  await p.getByRole('button',{name:'Editar mínimos',exact:true}).click();
  const modal=p.locator('.stock-minimum-modal');await modal.waitFor();
  await modal.getByPlaceholder('Escribe el nombre del material...').fill(material);return modal;
}
async function assertQuantitiesUntouched(p){
  const result=await p.evaluate(()=>({before:window.__minimumInitialQuantities,after:Object.fromEntries(Object.entries(window.__minimumDb).map(([id,row])=>[id,row.quantity])),calls:window.__minimumCalls}));
  assert.deepEqual(result.after,result.before);
  assert(!result.calls.some(call=>/quantities|entry|replenish|transfer|consumption|stock_movement/.test(call.name)));
}

try{
  for(const scope of scopes){
    const c=await setup({role:'supervisor',lot:scope.lot,zone:scope.zone}),p=c.p;
    const zoneSelect=await openStock(p,scope.zone);
    assert.deepEqual(await zoneSelect.locator('option').evaluateAll(options=>options.map(option=>option.value)),['',scope.zone]);
    const sub=scope.warehouses.find(warehouse=>warehouse.kind==='subwarehouse');assert(sub);
    const label=Object.keys(scope.remoteIds).find(label=>scope.remoteIds[label]===sub.id);
    await chooseWarehouse(p,label);let modal=await openEditor(p);
    const input=modal.getByRole('spinbutton',{name:`Mínimo de ${material}`,exact:true});assert.equal(await input.inputValue(),'4');
    await input.fill('9');await modal.getByRole('button',{name:'Cancelar',exact:true}).click();assert.equal((await calls(p)).length,0);
    modal=await openEditor(p);await modal.getByRole('spinbutton',{name:`Mínimo de ${material}`,exact:true}).fill('6');
    await modal.getByRole('button',{name:'Guardar mínimos',exact:true}).click();await modal.waitFor({state:'detached'});
    assert.deepEqual((await calls(p))[0],{name:'set_inventory_minimums_optimistic',args:{p_warehouse_id:sub.id,p_items:{[material]:6},p_expected:{[material]:4}}});
    assert.equal(await p.evaluate(id=>window.__minimumDb[id].minimum_quantity,sub.id),6);
    await chooseWarehouse(p,scope.centralLabel);modal=await openEditor(p);
    await modal.getByRole('heading',{name:'Margen de seguridad',exact:true}).waitFor();
    assert.equal(await modal.getByRole('spinbutton').count(),0);
    await modal.getByRole('button',{name:`Aumentar margen de ${material}`,exact:true}).click();
    assert.equal(await modal.locator('.safety-counter strong').innerText(),'35%');
    await modal.getByRole('button',{name:'Guardar mínimos',exact:true}).click();await modal.waitFor({state:'detached'});
    assert.deepEqual((await calls(p))[1],{name:'set_safety_percentages_optimistic',args:{p_warehouse_id:scope.central.id,p_items:{[material]:35},p_expected:{[material]:30}}});
    await assertQuantitiesUntouched(p);
    const queried=await p.evaluate(()=>window.__minimumQueries.filter(query=>query.table==='warehouse_inventory').map(query=>query.filters.find(([field])=>field==='warehouse_id')[1]));
    assert(queried.every(id=>scope.warehouseIds.includes(id)));
    pass(`Supervisor ${scope.zone}: own-zone-only list, cancel no-write, subwarehouse minimum and central safety use correct scoped RPC/ID; stock unchanged`);
    await c.close();
  }
  for(const role of ['owner','logistics']){
    const c=await setup({role}),p=c.p,scope=scopes.at(-1);const choice=await openStock(p,scope.zone);
    assert((await choice.locator('option').allTextContents()).includes('Olot'));
    await chooseWarehouse(p,scope.centralLabel);const modal=await openEditor(p);
    await modal.getByRole('button',{name:`Aumentar margen de ${material}`,exact:true}).click();
    await modal.getByRole('button',{name:'Guardar mínimos',exact:true}).click();await modal.waitFor({state:'detached'});
    assert.equal((await calls(p))[0].args.p_warehouse_id,scope.central.id);await assertQuantitiesUntouched(p);
    pass(`${role}: existing cross-zone minimum/safety access preserved without quantity changes`);await c.close();
  }
  {
    const c=await setup({role:'reports_viewer',display_name:'SOTS-CAP PICORNELL'}),p=c.p;
    assert.equal(await p.getByRole('button',{name:'STOCK',exact:true}).count(),0);
    assert.equal(await p.getByRole('button',{name:'Editar mínimos',exact:true}).count(),0);assert.deepEqual(await calls(p),[]);
    assert.equal(await p.getByRole('button',{name:'Descargar informe',exact:true}).count(),1);await assertQuantitiesUntouched(p);
    pass('Reports-only viewer remains read-only: no stock/minimum editor or write');await c.close();
  }
  {
    const c=await setup({role:'supervisor',zone:'Olot',lot:'Different lot'}),p=c.p;
    await p.getByRole('button',{name:'STOCK',exact:true}).click();await p.waitForTimeout(100);
    assert.equal(await p.getByRole('button',{name:'Editar mínimos',exact:true}).count(),0);assert.deepEqual(await calls(p),[]);
    assert.equal(await p.evaluate(()=>window.__minimumQueries.filter(query=>query.table==='warehouse_inventory').length),0);
    pass('Supervisor with mismatched lot cannot read or edit the similarly named zone');await c.close();
  }
  {
    const c=await setup({role:'supervisor',zone:'Olot'}),p=c.p,scope=scopes[0];await openStock(p,scope.zone);
    await chooseWarehouse(p,scope.locations[1]);const modal=await openEditor(p);
    await modal.getByRole('spinbutton',{name:`Mínimo de ${material}`,exact:true}).fill('6');
    await p.evaluate(()=>window.__minimumFailure='ADMIN_MINIMUM_ACCESS_DENIED');
    await modal.getByRole('button',{name:'Guardar mínimos',exact:true}).click();
    await p.getByRole('alert').filter({hasText:'No tienes permiso para editar los mínimos de este almacén.'}).waitFor();
    assert.equal(await p.evaluate(id=>window.__minimumDb[id].minimum_quantity,scope.remoteIds[scope.locations[1]]),4);
    await assertQuantitiesUntouched(p);await clearNotice(p);
    assert.equal(await modal.getByRole('spinbutton',{name:`Mínimo de ${material}`,exact:true}).inputValue(),'6');
    await modal.getByRole('button',{name:'Cancelar',exact:true}).click();
    pass('Legacy unique-zone supervisor opens editor; server denial retains draft, changes neither minimum nor stock, and stays closable');await c.close();
  }
  assert.deepEqual(errors,[]);assert.equal(externalRequests,0);
  console.log(JSON.stringify({checks,externalRequests,pageErrors:errors,productionWrites:0,actualApp:'main.jsx',backend:'mocked; SQL authorization must be tested separately'}));
}catch(error){console.error('SUPERVISOR MINIMUMS FAILURE',error,{checks,errors,externalRequests});if(activePage&&!activePage.isClosed()){console.error((await activePage.locator('body').innerText()).slice(-6000));await activePage.screenshot({path:artifactDir+'/failure.png',fullPage:true});}throw error;}
finally{await browser.close();await server.close();}
