// Read-only request coordination. Never use for writes, authorization grants,
// inventory quantities or consumption outboxes.
export function createScopedReadCache({ttlMs=300000,timeoutMs=20000,retryMs=10000,now=Date.now,maxEntries=8}={}) {
  const entries=new Map();
  const invalidate=key=>{const entry=entries.get(key);entries.delete(key);entry?.cancel?.();};
  function read(key,work,{force=false}={}) {
    let entry=entries.get(key);
    if(entry?.pending)return entry.pending;
    if(!force&&entry?.error&&now()<entry.retryAt)return Promise.reject(entry.error);
    const age=entry?.at===undefined?Infinity:now()-entry.at;
    if(!force&&!entry?.error&&age>=0&&age<ttlMs)return Promise.resolve(entry.value);
    if(!entry){
      while(entries.size>=maxEntries)invalidate(entries.keys().next().value);
      entry={};entries.set(key,entry);
    }
    const controller=new AbortController();let timer;
    const cancelled=new Promise((_,reject)=>{
      entry.cancel=()=>{controller.abort();reject(new Error('READ_SUPERSEDED'));};
      timer=setTimeout(()=>{controller.abort();reject(new Error('READ_TIMEOUT'));},timeoutMs);
    });
    entry.pending=Promise.race([Promise.resolve().then(()=>work(controller.signal)),cancelled])
      .then(value=>{
        if(controller.signal.aborted||entries.get(key)!==entry)throw new Error('READ_SUPERSEDED');
        entry.value=value;entry.at=now();delete entry.error;return value;
      }).catch(error=>{
        if(entries.get(key)===entry){entry.error=error;entry.retryAt=now()+retryMs;}
        throw error;
      }).finally(()=>{clearTimeout(timer);delete entry.pending;delete entry.cancel;});
    return entry.pending;
  }
  return {read,invalidate,clear:()=>{for(const key of entries.keys())invalidate(key);}};
}
