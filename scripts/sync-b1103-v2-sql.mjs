import {readFileSync,writeFileSync} from 'node:fs';
import {b1103RevisedGroups} from '../src/b1103-revised.mjs';
const path=new URL('../sql/b1103-photo-v2.sql',import.meta.url),source=readFileSync(path,'utf8');
const keys=b1103RevisedGroups().flatMap(([,items])=>items);
const next=source.replace(/'\[.*\]'::jsonb -- B1103_V2_KEYS/,`'${JSON.stringify(keys).replaceAll("'","''")}'::jsonb -- B1103_V2_KEYS`);
if(next===source&&!source.includes(JSON.stringify(keys)))throw new Error('B1103 SQL marker missing');
writeFileSync(path,next);console.log(`${keys.length} revised B1103 keys synchronized.`);
