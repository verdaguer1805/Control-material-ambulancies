import {createScopedReadCache} from './scoped-read-cache.mjs';
import {confirmedOperability} from './unit-operability.mjs';

export function createOperabilityReader({lot,unit,rpc,now=Date.now,timeoutMs=20000}) {
  const status=createScopedReadCache({ttlMs:5000,now,timeoutMs});
  const catalog=createScopedReadCache({ttlMs:300000,now,timeoutMs});
  const identities=createScopedReadCache({ttlMs:300000,now,timeoutMs});
  const args={p_expected_lot:lot,p_expected_unit:unit};
  let legacy=false;
  function validate(data){
    if(!confirmedOperability({...data,vehicles:data?.vehicles??[]},lot,unit))throw new Error('OPERABILITY_SCOPE_CHANGED');
    return data;
  }
  return {
    readStatus:options=>status.read('status',async signal=>{
      let data;
      if(legacy)data=await rpc('get_my_unit_operability',args,signal);
      else try{data=await rpc('get_my_unit_operability_status',args,signal);}
      catch(error){
        // Only a missing new RPC permits compatibility fallback, never denied
        // access, timeout or network failure. No repeated schema probes.
        if(!/PGRST202|42883/.test(String(error?.code||''))&&!/get_my_unit_operability_status.*does not exist|Could not find the function.*get_my_unit_operability_status/i.test(String(error?.message||'')))throw error;
        if(signal.aborted)throw new Error('READ_SUPERSEDED');
        data=await rpc('get_my_unit_operability',args,signal);legacy=true;
      }
      return validate(data);
    },options),
    readCatalog:()=>catalog.read('catalog',async signal=>{
      const data=validate(await rpc('get_my_unit_operability',args,signal));
      if(!Array.isArray(data.vehicles))throw new Error('INVALID_VEHICLE_CATALOG');
      // This response also contains a status snapshot, but MUST NOT replace
      // a newer status/write when a slow catalog response arrives.
      return data.vehicles;
    }),
    readVehicle:vehicle=>identities.read(vehicle,async signal=>{
      const data=await rpc('get_my_operability_vehicle',{...args,p_vehicle:vehicle},signal);
      if(!data?.verified||data.lot!==lot||data.vehicle!==vehicle||!data.plate)throw new Error('OPERABILITY_SCOPE_CHANGED');
      return data;
    }),
    invalidateStatus:()=>status.clear(),
    clear:()=>{status.clear();catalog.clear();identities.clear();},
  };
}
