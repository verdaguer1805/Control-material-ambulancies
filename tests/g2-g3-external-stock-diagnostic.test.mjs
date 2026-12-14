import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const sql=fs.readFileSync(new URL('../sql/g2-g3-external-stock-diagnostic.sql',import.meta.url),'utf8');

test('G2/G3 minimum diagnostic is read-only and exposes all affected scopes',()=>{
  assert.match(sql,/upper\(trim\(a\.unit\)\)\s*~\s*'\^G\[23\]'/);
  assert.match(sql,/expansion_warehouse_weights/);
  assert.match(sql,/expansion_material_baselines/);
  assert.match(sql,/CONFIRM_BEFORE_WRITE/);
  const executable=sql.replace(/--.*$/gm,'');
  assert.doesNotMatch(executable,/\b(insert|update|delete|alter|drop|create)\s+(into|from|table|view|function|policy|trigger)/i);
});
