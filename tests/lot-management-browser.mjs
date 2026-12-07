// Real main.jsx, local adapter only. Every non-local request is blocked.
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {createServer} from 'vite';
import {chromium} from 'file:///C:/Users/canpi/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs';
import {WAREHOUSE_DEPLOYMENTS,getWarehouseScope} from '../src/warehouse-config.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const scopes=WAREHOUSE_DEPLOYMENTS.map(c=>getWarehouseScope(c.lot,c.zone));
const lot=scopes[0].lot,material='Gasas 20x20';
const server=await createServer({root,configFile:false,optimizeDeps:{entries:['index.html']},server:{host:'127.0.0.1',port:0,watch:null},logLevel:'error'});
await server.listen();const base=`http://127.0.0.1:${server.httpServer.address().port}`;
const browser=await chromium.launch({headless:true,channel:'msedge'});
let external=0;const errors=[];
const context=await browser.newContext({viewport:{width:1200,height:950},serviceWorkers:'block'});
context.setDefaultTimeout(15000);
await context.route('**/*',route=>{
 const url=new URL(route.request().url());
 if(url.origin!==base){external++;return route.abort();}
 if(/^\/src\/supabase(?:\.js)?$/.test(url.pathname))return route.fulfill({contentType:'application/javascript',body:`
 export const hasSupabaseConnection=true;
 export const ensureAnonymousSession=async()=>({user:{id:'local-only'},access_token:'local-only'});
 export const supabase={rpc:(name,args)=>{const p=Promise.resolve(window.fixtureRpc(name,args));p.abortSignal=()=>p;return p;},
 from:table=>{const q={table,filters:[]};let b=new Proxy({},{get:(_,key)=>key==='then'?((resolve,reject)=>Promise.resolve(window.fixtureRead(q)).then(resolve,reject)):(...args)=>{if(key==='eq')q.filters.push(args);if(['insert','delete','update','upsert'].includes(key))throw Error('DIRECT_WRITE');return b;}});return b;}};
 `});
 return route.continue();
});
await context.addInitScript(({lot,material,scopes})=>{
 window.calls=[];window.rejectInventory=false;
 window.db=Object.fromEntries(scopes.flatMap(s=>s.warehouses.map(w=>[w.id,{warehouse_id:w.id,material,quantity:55,minimum_quantity:4,minimum_base_quantity:4,safety_percentage:30,pending_replenishment:0}])));
 window.fixtureRead=q=>{
  if(q.table==='warehouse_inventory'){
   const w=q.filters.find(([k])=>k==='warehouse_id')?.[1];if(!w)throw Error('UNSCOPED_READ');
   return {data:window.db[w]?[structuredClone(window.db[w])]:[],error:null};
  }return {data:[],error:null};
 };
 window.fixtureRpc=(name,args)=>{
  window.calls.push({name,args});
  if(name==='open_admin_access_session')return {data:{authorized:true,role:'reports_viewer',display_name:'SOTS-CAP PICORNELL',management_lot:lot,can_manage_devices:true,can_manage_inventory:true},error:null};
  if(name==='list_authorized_devices_for_admin')return {data:[{user_id:'00000000-0000-4000-8000-000000000011',device_id:'00000011',lot,unit:'G450',active:true,activated_at:'2026-12-01T10:00:00Z',last_seen_at:'2026-12-07T10:00:00Z'}],error:null};
  if(name==='set_inventory_quantities_optimistic'){
   if(window.rejectInventory)return {data:null,error:{message:'INVENTORY_CONFLICT'}};
   const row=window.db[args.p_warehouse_id];if(!row)throw Error('OUT_OF_SCOPE');
   if(row.quantity!==args.p_expected[material])return {data:null,error:{message:'INVENTORY_CONFLICT'}};
   row.quantity=args.p_items[material];return {data:1,error:null};
  }
  if(/^(set_|save_|revoke_|transfer|confirm_)/.test(name))throw Error('UNEXPECTED_WRITE:'+name);
  return {data:[],error:null};
 };
},{lot,material,scopes});
const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
try{
 await page.goto(base+'/#admin');
 await page.locator('input[name="admin-access-code"]').fill('local-fixture');
 await page.getByRole('button',{name:'Entrar',exact:true}).click();
 await page.getByRole('heading',{name:'Panel de administración'}).waitFor();
 assert.equal(await page.getByRole('button',{name:'Configurar códigos de acceso',exact:true}).count(),0);
 await page.getByRole('button',{name:'Móviles auditores',exact:true}).waitFor();
 await page.getByRole('button',{name:'Gestionar dispositivos',exact:true}).click();
 const modal=page.locator('.device-manager-modal');await modal.waitFor();
 assert.deepEqual(await modal.locator('.device-table-filters select').first().locator('option').allTextContents(),[lot]);
 await modal.getByRole('button',{name:'Cerrar',exact:true}).click();
 await page.getByRole('button',{name:'STOCK',exact:true}).click();
 const selects=page.locator('.stock-demo-scope select');
 assert.deepEqual(await selects.nth(0).locator('option').allTextContents(),[lot]);
 assert.deepEqual((await selects.nth(1).locator('option').allTextContents()).slice(1).sort(),['Blanes','Figueres','Girona','Olot']);
 for(const zone of ['Olot','Figueres','Girona','Blanes']){
  await selects.nth(1).selectOption(zone);
  await page.getByRole('button',{name:'Actualizar stock',exact:true}).waitFor();
  const scope=scopes.find(s=>s.zone===zone);
  await page.locator('.stock-demo-subtitle select').selectOption(scope.centralLabel);
  const button=page.getByRole('button',{name:'Editar inventario',exact:true});await button.click();
  const editor=page.locator('.stock-minimum-modal');await editor.waitFor();
  await editor.getByPlaceholder('Escribe el nombre del material...').fill(material);
  await editor.getByRole('spinbutton',{name:`Existencias de ${material}`,exact:true}).fill('56');
  await editor.getByRole('button',{name:'Guardar inventario',exact:true}).click();
  await editor.waitFor({state:'detached'});
  await page.locator('.app-notice-backdrop').waitFor({state:'detached'});
  assert.equal(await page.evaluate(w=>window.db[w].quantity,scope.central.id),56);
 }
 const writes=await page.evaluate(()=>window.calls.filter(c=>c.name==='set_inventory_quantities_optimistic'));
 assert.equal(writes.length,4);assert.deepEqual(writes.map(c=>c.args.p_warehouse_id).sort(),scopes.map(s=>s.central.id).sort());
 assert.deepEqual(errors,[]);assert.equal(external,0);
 console.log('PASS real admin UI: delegated device button, auditor button, no code management, only Lot 5, four zones inventory open/save/close; 0 external requests');
}catch(error){console.error((await page.locator('body').innerText()).slice(-4000));throw error;}
finally{await context.close();await browser.close();await server.close();}
