import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { webkit, chromium } from 'playwright';

const root = process.cwd();
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
const viewports = [
  [360, 640],
  [360, 780],
  [375, 667],
  [390, 844],
  [393, 873],
  [412, 915],
  [430, 932]
];

function startServer() {
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      let path = resolve(root, '.' + decodeURIComponent(url.pathname));
      if (path !== root && !path.startsWith(root + sep)) throw new Error('bad path');
      if ((await stat(path)).isDirectory()) path = resolve(path, 'index.html');
      const body = await readFile(path);
      res.writeHead(200, { 'Content-Type': types[extname(path)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      res.end(body);
    } catch {
      res.writeHead(404);
      res.end('Not found');
    }
  });
  return new Promise(resolveServer => {
    server.listen(0, '127.0.0.1', () => resolveServer(server));
  });
}

async function pageState(page) {
  return page.evaluate(() => {
    const doc = document.documentElement;
    const tile = [...document.querySelectorAll('.face.is-active .tile')].find(node => !node.classList.contains('absent'));
    const goal = document.querySelector('.face.is-active .target .goal');
    const rect = tile?.getBoundingClientRect();
    const controls = document.querySelector('.dock')?.getBoundingClientRect();
    const dialog = [...document.querySelectorAll('dialog')].find(node => node.open);
    const dialogRect = dialog?.getBoundingClientRect();
    return {
      scroll: doc.scrollHeight > doc.clientHeight + 1 || document.body.scrollHeight > window.innerHeight + 1,
      timer: document.querySelector('#timer')?.textContent,
      goal: goal?.textContent || '',
      tileText: tile?.querySelector('.num')?.textContent || '',
      tileW: rect ? Math.round(rect.width) : 0,
      tileH: rect ? Math.round(rect.height) : 0,
      tileVisible: Boolean(rect && rect.width >= 24 && rect.bottom <= window.innerHeight + 1 && rect.top >= 0),
      controlsVisible: Boolean(controls && controls.bottom <= window.innerHeight + 1 && controls.top >= 0),
      dialogFits: !dialogRect || (dialogRect.top >= -1 && dialogRect.bottom <= window.innerHeight + 1 && dialog.scrollHeight <= dialog.clientHeight + 2),
      size: document.body.dataset.size,
      overflow: getComputedStyle(document.body).overflow
    };
  });
}

async function openGame(browser, width, height, { fresh = false } = {}) {
  const context = await browser.newContext({
    viewport: { width, height },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(String(error)));
  if (!fresh) await page.addInitScript(() => localStorage.setItem('koob.completed.v1', '1'));
  await page.goto(page.url() === 'about:blank' ? globalThis.__koobUrl : globalThis.__koobUrl, { waitUntil: 'networkidle' });
  await page.waitForTimeout(250);
  return { context, page, errors };
}

function fail(list, label, reason) {
  list.push({ label, ok: false, reason });
}

function pass(list, label) {
  list.push({ label, ok: true, reason: '' });
}

const server = await startServer();
const port = server.address().port;
globalThis.__koobUrl = 'http://127.0.0.1:' + port + '/';
const results = [];

for (const [engineName, engine] of [['webkit', webkit], ['chromium', chromium]]) {
  const browser = await engine.launch();
  for (const [width, height] of viewports) {
    const label = engineName + ' ' + width + 'x' + height;
    const { context, page, errors } = await openGame(browser, width, height);
    const state = await pageState(page);
    const tile = page.locator('.face.is-active .tile:not(.absent)').first();
    await tile.tap();
    const selected = await page.locator('.face.is-active .tile.selected').count();
    if (errors.length) fail(results, label, errors.join('; '));
    else if (state.scroll) fail(results, label, 'page scrolls');
    else if (!state.tileVisible || !state.tileText || !state.goal) fail(results, label, 'tiles or target missing');
    else if (!state.controlsVisible) fail(results, label, 'controls off screen');
    else if (state.size === '7' && Math.min(state.tileW, state.tileH) < 44) fail(results, label, '7x7 tiles under 44px');
    else if (selected < 1) fail(results, label, 'tile tap did not select');
    else pass(results, label);
    await context.close();
  }

  const intro = await openGame(browser, 360, 640, { fresh: true });
  const coachVisible = await intro.page.locator('#coach').isVisible();
  const coachState = await pageState(intro.page);
  const coached = await intro.page.locator('.face.is-active .tile.coached').count();
  const timerBefore = coachState.timer;
  await intro.page.waitForTimeout(1200);
  const timerAfter = await intro.page.locator('#timer').textContent();
  if (!coachVisible || coachState.scroll || coached < 2) fail(results, engineName + ' first-board tutorial', 'tutorial missing or page scrolls');
  else if (timerBefore !== timerAfter) fail(results, engineName + ' first-board tutorial', 'timer ran during the tutorial');
  else pass(results, engineName + ' first-board tutorial');
  await intro.context.close();

  const slides = await openGame(browser, 360, 640);
  await slides.page.locator('#help').tap();
  await slides.page.locator('#show-intro').tap();
  for (let i = 0; i < 3; i++) {
    const state = await pageState(slides.page);
    const name = engineName + ' intro slide ' + (i + 1);
    if (state.scroll || !state.dialogFits) fail(results, name, 'intro needs scrolling');
    else pass(results, name);
    if (i < 2) await slides.page.locator('#intro-next').tap();
  }
  await slides.context.close();

  const pop = await openGame(browser, 375, 667);
  await pop.page.locator('#help').tap();
  const rules = await pageState(pop.page);
  if (rules.scroll || !rules.dialogFits) fail(results, engineName + ' how to play', 'popup needs scrolling');
  else pass(results, engineName + ' how to play');
  await pop.page.locator('#replay-tips').tap();
  const tipState = await pageState(pop.page);
  const tipOpen = await pop.page.locator('#tip').evaluate(node => node.open);
  if (!tipOpen || tipState.scroll || !tipState.dialogFits) fail(results, engineName + ' tip popup', 'tip needs scrolling');
  else pass(results, engineName + ' tip popup');
  for (let i = 0; i < 12; i++) {
    const open = await pop.page.locator('#tip').evaluate(node => node.open);
    if (!open) break;
    await pop.page.locator('#tip-ok').tap();
  }
  await pop.page.locator('#help').tap();
  await pop.page.locator('#close-rules').tap();
  await pop.page.evaluate(() => { window.koob.timeLeft = 0.05; });
  await pop.page.waitForTimeout(400);
  const over = await pageState(pop.page);
  if (over.scroll || !over.dialogFits) fail(results, engineName + ' game over', 'summary needs scrolling');
  else pass(results, engineName + ' game over');
  await pop.context.close();

  const safe = await openGame(browser, 390, 844);
  await safe.page.evaluate(() => {
    document.documentElement.style.setProperty('--safe-top', '47px');
    document.documentElement.style.setProperty('--safe-bottom', '34px');
    window.dispatchEvent(new Event('resize'));
  });
  await safe.page.waitForTimeout(150);
  const safeState = await pageState(safe.page);
  if (safeState.scroll || !safeState.controlsVisible || !safeState.tileVisible) fail(results, engineName + ' safe area', 'safe-area layout failed');
  else pass(results, engineName + ' safe area');
  await safe.context.close();

  const bar = await openGame(browser, 360, 780);
  await bar.page.setViewportSize({ width: 360, height: 640 });
  await bar.page.waitForTimeout(200);
  const barState = await pageState(bar.page);
  if (barState.scroll || !barState.controlsVisible || !barState.tileText) fail(results, engineName + ' address bar', 'resize left the page scrolling or empty');
  else pass(results, engineName + ' address bar');
  await bar.context.close();

  const frozen = await openGame(browser, 390, 844);
  const before = await frozen.page.locator('#timer').textContent();
  await frozen.page.evaluate(() => {
    document.querySelectorAll('[data-face]').forEach(face => face.replaceChildren());
  });
  await frozen.page.waitForTimeout(1200);
  const after = await frozen.page.locator('#timer').textContent();
  if (before !== after) fail(results, engineName + ' timer guard', 'timer ran after the board was cleared');
  else pass(results, engineName + ' timer guard');
  await frozen.context.close();

  await browser.close();
}

server.close();

const failed = results.filter(row => !row.ok);
for (const row of results) {
  console.log((row.ok ? 'PASS' : 'FAIL') + '  ' + row.label + (row.reason ? ' — ' + row.reason : ''));
}
console.log(failed.length ? failed.length + ' failed' : 'All ' + results.length + ' phone checks passed');
if (failed.length) process.exit(1);
