import test from 'node:test';
import assert from 'node:assert/strict';
import {TSNU_FINISH_REMINDER_TEXT,TSNU_FINISH_REMINDER_DURATION_MS} from '../src/tsnu-finish-reminder.mjs';

test('TSNU finish reminder is brief and names the auxiliary ramp battery',()=>{
  assert.equal(TSNU_FINISH_REMINDER_TEXT,'Recordar apagar batería auxiliar rampa');
  assert.ok(TSNU_FINISH_REMINDER_DURATION_MS>=5000 && TSNU_FINISH_REMINDER_DURATION_MS<=6000);
});
