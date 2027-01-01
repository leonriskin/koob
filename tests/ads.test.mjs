import test from 'node:test';
import assert from 'node:assert/strict';
import { interstitialDue, detectAdProvider } from '../src/ads.js';
import { CONFIG } from '../src/config.js';

test('an interstitial waits for a loss, two runs, and the first three minutes', () => {
  assert.equal(CONFIG.adEveryRuns, 2);
  assert.equal(CONFIG.adMinSessionSeconds, 180);
  assert.equal(interstitialDue({ lostPrevious: false, sessionMs: 200000, runsSinceAd: 4 }), false);
  assert.equal(interstitialDue({ lostPrevious: true, sessionMs: 179000, runsSinceAd: 4 }), false);
  assert.equal(interstitialDue({ lostPrevious: true, sessionMs: 180000, runsSinceAd: 1 }), false);
  assert.equal(interstitialDue({ lostPrevious: true, sessionMs: 180000, runsSinceAd: 2 }), true);
});

test('without a portal SDK or native bridge the ads provider is the no-op', () => {
  assert.equal(detectAdProvider(), 'noop');
});
