import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const sql=readFileSync(new URL('../sql/supervisor-minimums-v1.sql',import.meta.url),'utf8');

test('minimum migration accepts the verified compact server guard without widening role matching',()=>{
 const pattern=sql.match(/old_guard:=\$pattern\$(.*?)\$pattern\$;/s)?.[1];
 assert.ok(pattern);
 const matches=definition=>[...definition.matchAll(new RegExp(pattern,'gi'))].length;
 const compact="if not public.admin_has_role(array['owner','logistics'])then raise exception 'ADMIN_ROLE_ACCESS_DENIED';end if;";
 const spaced="if not public.admin_has_role(array['owner','logistics']) then raise exception 'ADMIN_ROLE_ACCESS_DENIED'; end if;";
 assert.equal(matches(compact),1);
 assert.equal(matches(spaced),1);
 assert.equal(matches(spaced.replaceAll(' then ', '\r\n then\r\n ')),1);
 assert.equal(matches(compact+'\n'+spaced),2,'duplicate guard still triggers migration rejection');
 assert.equal(matches(compact.replace("'logistics'","'supervisor'")),0);
 assert.equal(matches(compact.replace("'owner','logistics'","'owner','logistics','reports_viewer'")),0);
 assert.equal(matches(compact.replace('ADMIN_ROLE_ACCESS_DENIED','OTHER_ERROR')),0);
 assert.match(sql,/if matches<>1 then raise exception 'MINIMUM_RPC_DEFINITION_REVIEW_REQUIRED/);
});

test('minimum permission migration is scoped, transactional and does not edit stock or global authorization',()=>{
 assert.match(sql,/begin;[\s\S]*commit;/);
 assert.match(sql,/where user_id=auth.uid\(\) and expires_at>now\(\)/);
 assert.match(sql,/perform public.require_admin_warehouse\(p_warehouse_id\)/);
 assert.match(sql,/to_jsonb\(v_session\)->>'lot'/);
 assert.match(sql,/count\(distinct w.lot\)/);
 assert.match(sql,/ADMIN_MINIMUM_SCOPE_AMBIGUOUS/);
 assert.match(sql,/v_lot is distinct from v_allowed_lot/);
 assert.match(sql,/array\['owner','logistics','supervisor'\]/);
 for(const signature of [
  'set_inventory_minimums_optimistic(text,jsonb,jsonb)',
  'set_safety_percentages_optimistic(text,jsonb,jsonb)',
  'set_inventory_safety_percentages(text,jsonb)',
  'set_expansion_safety_percentages(text,jsonb)',
 ])assert(sql.includes(signature));
 assert.match(sql,/MINIMUM_RPC_DEFINITION_REVIEW_REQUIRED/);
 assert.match(sql,/pg_get_functiondef\(target\)/);
 assert.match(sql,/execute regexp_replace\(definition,old_guard,new_guard,'i'\)/);
 assert.doesNotMatch(sql,/\b(?:update|delete from|insert into|truncate)\s+public\./i);
 assert.doesNotMatch(sql,/create or replace function public\.(?:admin_has_role|require_admin_warehouse|admin_can_access_zone)\(/i);
 assert.doesNotMatch(sql,/grant\s+.*\s+to\s+(?:public|anon)\b/i);
});
