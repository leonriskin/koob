import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('HTML and every browser runtime module use the same asset version', async () => {
  const read = p => readFile(new URL('../' + p, import.meta.url), 'utf8');
  const { version } = JSON.parse(await read('package.json'));
  const html = await read('index.html');
  const main = await read('src/main.js');
  assert.ok(html.includes('KOOB v' + version));
  for (const path of ['style.css', 'main.js']) assert.ok(html.includes('./src/' + path + '?v=' + version + '"'));
  for (const path of ['game.js', 'config.js', 'effects.js', 'audio.js']) {
    assert.ok(main.includes("'./" + path + '?v=' + version + "'"));
  }
});

test('reactor, lives, and burnout language are gone from the playable shell', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const css = await readFile(new URL('../src/style.css', import.meta.url), 'utf8');
  const main = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');
  for (const text of [html, css, main]) {
    assert.equal(/reactor|burnout|OFFLINE|overheat/i.test(text), false);
  }
  assert.ok(html.includes('show-intro') || html.includes('See the four colors'));
  assert.ok(main.includes('showInterstitialAd'));
});
