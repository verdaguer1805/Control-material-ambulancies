// Mechanical SQL catalogue generation. Does not connect to any database.
import {readFileSync,writeFileSync} from 'node:fs';
import {SL_ITEMS} from '../src/sl-checklist.mjs';
const path=new URL('../sql/sl-checklist-v1.sql',import.meta.url);
const source=readFileSync(path,'utf8');
const marker=/ select '(?:__SL_CATALOG_JSON__|\[.*\])'::jsonb;/;
if(!marker.test(source))throw new Error('SQL catalogue marker missing');
const replacement=" select '"+JSON.stringify(SL_ITEMS).replaceAll("'","''")+"'::jsonb;";
writeFileSync(path,source.replace(marker,()=>replacement));
console.log(`SL SQL catalogue: ${SL_ITEMS.length} elements`);
