import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const sql=fs.readFileSync(new URL('../sql/g2-g3-external-stock-v1.sql',import.meta.url),'utf8');

test('G2/G3 migration is transactional, scoped and preserves operational data',()=>{
  assert.match(sql,/begin;[\s\S]*commit;/);
  assert.match(sql,/upper\(trim\(a\.unit\)\)\s*!~\s*'\^G\[23\]'/);
  assert.match(sql,/set unit_count=/);
  assert.match(sql,/minimum_base_quantity=b\.minimum_quantity\*x\.unit_count/);
  assert.match(sql,/recalculate_expansion_central/);
  assert.match(sql,/UNIT_EXTERNAL_STOCK/);
  assert.match(sql,/\$g2g3_guard\$begin[\s\S]*\$g2g3_guard\$/);
  assert.match(sql,/E'\\\\yBEGIN\\\\y'/);
  assert.match(sql,/1, 1, 'i'/);
  assert.match(sql,/UNIT_WAREHOUSE_NOT_CONFIGURED/);
  assert.doesNotMatch(sql,/delete\s+from\s+public\.(?:unit_warehouse_assignments|warehouse_inventory|stock_movements|checklist)/i);
  assert.doesNotMatch(sql,/update\s+public\.warehouse_inventory[\s\S]*\n\s*quantity\s*=/i);
});
