import test from 'node:test';
import assert from 'node:assert/strict';
import { canIosSwitch, canVibrate, createHaptics, hapticPlan } from '../src/haptics.js';

test('haptic patterns differ for select, correct, and wrong', () => {
  assert.equal(hapticPlan('select'), 10);
  assert.deepEqual(hapticPlan('correct'), [12, 28, 18]);
  assert.deepEqual(hapticPlan('wrong'), [22, 36, 22]);
  assert.notDeepEqual(hapticPlan('select'), hapticPlan('wrong'));
});

test('vibrate is used when the browser exposes it', () => {
  const calls = [];
  const haptics = createHaptics({
    navigator: { vibrate(pattern) { calls.push(pattern); return true; } },
    document: { createElement() { return {}; }, body: null }
  });
  assert.equal(haptics.mode, 'vibrate');
  assert.equal(haptics.pulse('correct'), true);
  assert.deepEqual(calls, [[12, 28, 18]]);
});

test('iOS switch fallback is harmless when neither API exists', () => {
  const haptics = createHaptics({
    navigator: {},
    document: {
      createElement() { return { setAttribute() {}, hasAttribute() { return false; } }; },
      body: { appendChild() {} }
    }
  });
  assert.equal(canVibrate({}), false);
  assert.equal(canIosSwitch({ createElement() { return {}; } }), false);
  assert.equal(haptics.mode, 'none');
  assert.equal(haptics.pulse('select'), false);
});

test('disabled haptics do not fire', () => {
  let fired = 0;
  const haptics = createHaptics({
    navigator: { vibrate() { fired += 1; return true; } },
    document: { createElement() { return {}; } }
  });
  haptics.setEnabled(false);
  assert.equal(haptics.pulse('wrong'), false);
  assert.equal(fired, 0);
});
