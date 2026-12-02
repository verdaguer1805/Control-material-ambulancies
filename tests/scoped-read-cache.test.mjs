import test from 'node:test';
import assert from 'node:assert/strict';
import {createScopedReadCache} from '../src/scoped-read-cache.mjs';
const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};};

test('focus/online/visibility bursts share one request, success expires and scopes remain separate',async()=>{
 let now=0,calls=0;const cache=createScopedReadCache({now:()=>now,ttlMs:300000}),work=async()=>++calls;
 assert.deepEqual(await Promise.all(Array.from({length:20},()=>cache.read('lot5:Olot:G450',work))),Array(20).fill(1));
 now=299999;assert.equal(await cache.read('lot5:Olot:G450',work),1);
 assert.equal(await cache.read('lot5:Girona:G450',work),2);
 assert.equal(await cache.read('lot2:Olot:G450',work),3);
 assert.equal(await cache.read('lot5:Olot:G451',work),4);
 now=300000;assert.equal(await cache.read('lot5:Olot:G450',work),5);
});

test('invalidation aborts a previous scope and late response cannot poison the replacement',async()=>{
 const cache=createScopedReadCache(),old=deferred();let signal;
 const a=cache.read('scope',s=>{signal=s;return old.promise;});
 await Promise.resolve();cache.clear();await assert.rejects(a,/READ_SUPERSEDED/);assert.equal(signal.aborted,true);
 assert.equal(await cache.read('scope',async()=>2),2);old.resolve(1);await new Promise(r=>setImmediate(r));
 assert.equal(await cache.read('scope',async()=>3),2);
});

test('timeout clears in-flight lock, backs off automatic failures and manual retry works',async()=>{
 let now=0,calls=0,signal;const cache=createScopedReadCache({timeoutMs:10,retryMs:10000,now:()=>now});
 await assert.rejects(cache.read('a',s=>{calls++;signal=s;return new Promise(()=>{});}),/READ_TIMEOUT/);
 assert.equal(signal.aborted,true);
 await assert.rejects(cache.read('a',async()=>++calls),/READ_TIMEOUT/);assert.equal(calls,1);
 assert.equal(await cache.read('a',async()=>++calls,{force:true}),2);
});

test('memory is bounded and backward clock does not extend cached freshness',async()=>{
 let now=100;const cache=createScopedReadCache({now:()=>now,maxEntries:2});
 await cache.read('a',async()=>1);await cache.read('b',async()=>2);await cache.read('c',async()=>3);
 assert.equal(await cache.read('a',async()=>4),4);now=0;assert.equal(await cache.read('a',async()=>5),5);
});
