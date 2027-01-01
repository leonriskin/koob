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
    const view = window.koobView;
    const snap = view?.snapshot(window.koob?.faceIndex ?? 0);
    const tile = [...document.querySelectorAll('.face.is-active .tile')].find(node => !node.classList.contains('absent'));
    const goal = document.querySelector('.face.is-active .target .goal');
    const rect = tile?.getBoundingClientRect();
    const controls = document.querySelector('#menu-button')?.getBoundingClientRect();
    const hint = document.querySelector('#hint')?.getBoundingClientRect();
    const dialog = [...document.querySelectorAll('dialog')].find(node => node.open);
    const dialogRect = dialog?.getBoundingClientRect();
    const webgl = Boolean(view);
    return {
      scroll: doc.scrollHeight > doc.clientHeight + 1 || document.body.scrollHeight > window.innerHeight + 1,
      timer: document.querySelector('#timer')?.textContent,
      goal: webgl ? (snap?.goal || '') : (goal?.textContent || ''),
      tileText: webgl ? (snap?.tileText || '') : (tile?.querySelector('.num')?.textContent || ''),
      tileW: webgl ? (snap?.tileW || 0) : (rect ? Math.round(rect.width) : 0),
      tileH: webgl ? (snap?.tileH || 0) : (rect ? Math.round(rect.height) : 0),
      tileVisible: webgl ? Boolean(snap?.tileVisible) : Boolean(rect && rect.width >= 24 && rect.bottom <= window.innerHeight + 1 && rect.top >= 0),
      controlsVisible: Boolean(controls && controls.width >= 44 && controls.height >= 44 && controls.bottom <= window.innerHeight + 1 && controls.top >= 0 && hint && hint.bottom <= window.innerHeight + 1 && hint.top >= 0),
      dialogFits: !dialogRect || (dialogRect.top >= -1 && dialogRect.bottom <= window.innerHeight + 1 && dialog.scrollHeight <= dialog.clientHeight + 2),
      size: document.body.dataset.size,
      overflow: getComputedStyle(document.body).overflow,
      selected: webgl ? (snap?.selected || 0) : document.querySelectorAll('.face.is-active .tile.selected').length,
      locked: webgl ? (snap?.locked || 0) : document.querySelectorAll('.face.is-active .tile.locked').length,
      coached: webgl ? (snap?.coached || 0) : document.querySelectorAll('.face.is-active .tile.coached').length,
      music: Boolean(document.querySelector('#music-toggle')),
      faceWidthRatio: webgl ? (snap?.faceWidthRatio || 0) : 0,
      goalKind: webgl ? (snap?.goalKind || '') : (document.querySelector('.face.is-active .target')?.dataset.kind || ''),
      goalOp: webgl ? (snap?.goalOp || '') : (document.querySelector('.face.is-active .target .op')?.textContent || ''),
      numberPx: webgl ? (snap?.numberPx || 0) : Number.parseFloat(getComputedStyle(tile?.querySelector('.num') || document.body).fontSize) || 0,
      banner: document.querySelector('#goal-banner')?.textContent?.replace(/\s+/g, ' ').trim() || '',
      bannerVisible: (() => {
        const node = document.querySelector('#goal-banner');
        const rect = node?.getBoundingClientRect();
        return Boolean(rect && rect.height >= 28 && rect.top >= 0 && rect.bottom <= window.innerHeight + 1);
      })(),
      hintGap: (() => {
        const hint = document.querySelector('#hint')?.getBoundingClientRect();
        const fit = webgl ? view.fitReport(window.koob?.faceIndex ?? 0) : null;
        if (!hint || !fit) return 999;
        return Math.round(hint.top - fit.bottom);
      })(),
      pageMargin: (() => {
        const fit = webgl ? view.fitReport(window.koob?.faceIndex ?? 0) : null;
        if (!fit) return 0;
        return +Math.min(fit.left / window.innerWidth, (window.innerWidth - fit.right) / window.innerWidth).toFixed(3);
      })(),
      fit: webgl ? view.fitReport(window.koob?.faceIndex ?? 0) : null
    };
  });
}

async function openGame(browser, width, height, { fresh = false } = {}) {
  const context = await browser.newContext({
    viewport: { width, height },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 3
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(String(error)));
  if (!fresh) await page.addInitScript(() => localStorage.setItem('koob.completed.v1', '1'));
  await page.goto(page.url() === 'about:blank' ? globalThis.__koobUrl : globalThis.__koobUrl, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => {
    if (window.koobView) {
      const snap = window.koobView.snapshot(window.koob?.faceIndex ?? 0);
      const spinning = document.body.classList.contains('intro-spin');
      return Boolean(snap.tileText && snap.goal && snap.tileVisible && snap.tileW >= 44 && snap.tileH >= 44 && !spinning);
    }
    const tile = document.querySelector('.face.is-active .tile:not(.absent) .num');
    const goal = document.querySelector('.face.is-active .target .goal');
    return Boolean(tile?.textContent && goal?.textContent && getComputedStyle(tile).opacity !== '0');
  }, null, { timeout: 8000 }).catch(() => {});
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
    const tapped = await page.evaluate(() => {
      const game = window.koob;
      const face = game.faceIndex;
      const index = game.faces[face].tiles.findIndex((tile, i) => tile && i !== game.center && tile.lockUntil <= game.correct);
      if (window.koobView) {
        const box = window.koobView.tileRect(face, index);
        return box ? { x: box.x, y: box.y } : null;
      }
      const node = document.querySelector('.face.is-active .tile[data-index="' + index + '"]');
      const rect = node?.getBoundingClientRect();
      return rect ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 } : null;
    });
    if (tapped) await page.touchscreen.tap(tapped.x, tapped.y);
    const selected = (await pageState(page)).selected;
    if (errors.length) fail(results, label, errors.join('; '));
    else if (state.scroll) fail(results, label, 'page scrolls');
    else if (!state.tileVisible || !state.tileText || !state.goal) fail(results, label, 'tiles or target missing');
    else if (!state.controlsVisible) fail(results, label, 'controls off screen');
    else if (Math.min(state.tileW, state.tileH) < 44) fail(results, label, 'tiles under 44px');
    else if (!state.fit?.inside) fail(results, label, 'cube or tiles cropped');
    else if (Math.min(state.fit?.marginX ?? 0, state.fit?.marginY ?? 0) < 0.045) fail(results, label, 'cube margin too tight');
    else if ((state.fit?.marginX ?? 1) > 0.12 && (state.fit?.marginY ?? 1) > 0.12) fail(results, label, 'cube too small for the stage');
    else if (height >= width && (state.pageMargin < 0.055 || state.pageMargin > 0.095)) fail(results, label, 'portrait side margin is not about 6-8%');
    else if (height >= width && state.hintGap > 86) fail(results, label, 'empty band under the cube');
    else if (state.goalKind !== 'medallion' || !state.goalOp) fail(results, label, 'target medallion missing');
    else if (!state.bannerVisible || !state.banner.includes(state.goal) || !state.banner.includes(state.goalOp)) fail(results, label, 'target banner missing');
    else if (state.numberPx < 22) fail(results, label, 'tile numbers too small');
    else if (selected < 1) fail(results, label, 'tile tap did not select');
    else if (!state.music) fail(results, label, 'music toggle missing');
    else pass(results, label);
    await context.close();
  }

  const intro = await openGame(browser, 360, 640, { fresh: true });
  await intro.page.locator('#coach').waitFor({ state: 'visible', timeout: 2500 }).catch(() => {});
  const coachVisible = await intro.page.locator('#coach').isVisible();
  const coachState = await pageState(intro.page);
  const coached = (await pageState(intro.page)).coached;
  const timerBefore = coachState.timer;
  await intro.page.waitForTimeout(1200);
  const timerAfter = await intro.page.locator('#timer').textContent();
  if (!coachVisible || coachState.scroll || coached < 2) fail(results, engineName + ' first-board tutorial', 'tutorial missing or page scrolls');
  else if (timerBefore !== timerAfter) fail(results, engineName + ' first-board tutorial', 'timer ran during the tutorial');
  else pass(results, engineName + ' first-board tutorial');
  await intro.context.close();

  const slides = await openGame(browser, 360, 640);
  await slides.page.locator('#menu-button').tap();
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
  await pop.page.locator('#menu-button').tap();
  await pop.page.locator('#help').tap();
  const rules = await pageState(pop.page);
  if (rules.scroll || !rules.dialogFits) fail(results, engineName + ' how to play', 'popup needs scrolling');
  else pass(results, engineName + ' how to play');
  await pop.page.locator('#replay-tips').tap();
  await pop.page.locator('#tip').waitFor({ state: 'visible', timeout: 2500 }).catch(() => {});
  const tipState = await pageState(pop.page);
  const tipOpen = await pop.page.locator('#tip').evaluate(node => node.open);
  if (!tipOpen || tipState.scroll || !tipState.dialogFits) fail(results, engineName + ' tip popup', 'tip needs scrolling');
  else pass(results, engineName + ' tip popup');
  for (let i = 0; i < 12; i++) {
    const open = await pop.page.locator('#tip').evaluate(node => node.open);
    if (!open) break;
    await pop.page.waitForTimeout(450);
    await pop.page.locator('#tip-ok').tap();
  }
  await pop.page.locator('#menu-button').tap();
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

  const loaded = await openGame(browser, 390, 844, { fresh: true });
  await loaded.page.waitForTimeout(2000);
  const loadedState = await pageState(loaded.page);
  if (!loadedState.tileVisible || !loadedState.tileText || !loadedState.goal) fail(results, engineName + ' tiles after 2s', 'front face has no visible tiles');
  else pass(results, engineName + ' tiles after 2s');
  await loaded.context.close();

  const frozen = await openGame(browser, 390, 844);
  const before = await frozen.page.locator('#timer').textContent();
  await frozen.page.evaluate(() => {
    document.querySelectorAll('[data-face]').forEach(face => face.replaceChildren());
    window.koobView?.hideTiles();
  });
  await frozen.page.waitForTimeout(1200);
  const after = await frozen.page.locator('#timer').textContent();
  if (before !== after) fail(results, engineName + ' timer guard', 'timer ran after the board was cleared');
  else pass(results, engineName + ' timer guard');
  await frozen.context.close();

  const tipUnlock = await openGame(browser, 390, 844);
  const firstPair = await tipUnlock.page.evaluate(() => {
    const game = window.koob;
    const face = game.face;
    for (let i = 0; i < face.tiles.length; i++) {
      const a = face.tiles[i];
      if (!a || i === game.center || a.lockUntil > game.correct) continue;
      for (let j = 0; j < face.tiles.length; j++) {
        const b = face.tiles[j];
        if (i === j || !b || j === game.center || b.lockUntil > game.correct) continue;
        if (a.value + b.value !== face.target) continue;
        const A = window.koobView.tileRect(0, i);
        const B = window.koobView.tileRect(0, j);
        if (A && B) return { ax: A.x, ay: A.y, bx: B.x, by: B.y };
      }
    }
    return null;
  });
  if (firstPair) {
    await tipUnlock.page.touchscreen.tap(firstPair.ax, firstPair.ay);
    await tipUnlock.page.waitForTimeout(80);
    await tipUnlock.page.touchscreen.tap(firstPair.bx, firstPair.by);
  }
  const tipShown = await tipUnlock.page.locator('#tip').waitFor({ state: 'visible', timeout: 4000 }).then(() => true).catch(() => false);
  const tipTimer = await tipUnlock.page.locator('#timer').textContent();
  await tipUnlock.page.waitForTimeout(700);
  const tipTimerLater = await tipUnlock.page.locator('#timer').textContent();
  if (await tipUnlock.page.locator('#tip').evaluate(node => node.open).catch(() => false)) {
    await tipUnlock.page.waitForTimeout(450);
    await tipUnlock.page.locator('#tip-ok').tap();
    await tipUnlock.page.waitForTimeout(200);
  }
  const sockets = await tipUnlock.page.evaluate(() => window.koobView?.snapshot(window.koob.faceIndex)?.locked || document.querySelectorAll('.face.is-active .tile.locked').length);
  const unlocked = await tipUnlock.page.evaluate(() => {
    const game = window.koob;
    const face = game.face;
    for (let i = 0; i < face.tiles.length; i++) {
      const a = face.tiles[i];
      if (!a || i === game.center || a.lockUntil > game.correct) continue;
      const box = window.koobView.tileRect(game.faceIndex, i);
      if (box) return { x: box.x, y: box.y };
    }
    return null;
  });
  if (unlocked) await tipUnlock.page.touchscreen.tap(unlocked.x, unlocked.y);
  const selectedAfterTip = await tipUnlock.page.evaluate(() => window.koob.selected);
  if (!tipShown) fail(results, engineName + ' tip unlock', 'combo tip did not open');
  else if (tipTimer !== tipTimerLater) fail(results, engineName + ' tip unlock', 'timer ran while the tip was open');
  else if (selectedAfterTip == null) fail(results, engineName + ' tip unlock', 'tiles stayed blocked after the tip');
  else if (sockets < 2) fail(results, engineName + ' tip unlock', 'solved tiles did not become sockets');
  else pass(results, engineName + ' tip unlock');
  await tipUnlock.context.close();

  const menuPause = await openGame(browser, 360, 640);
  await menuPause.page.waitForFunction(() => !document.body.classList.contains('intro-spin'), null, { timeout: 8000 });
  const startTimer = await menuPause.page.evaluate(() => document.querySelector('#timer').textContent);
  const introHeld = await menuPause.page.evaluate(() => window.koob.timeLeft >= 119.5);
  const menuBefore = startTimer;
  await menuPause.page.locator('#menu-button').tap();
  await menuPause.page.waitForTimeout(800);
  const menuAfter = await menuPause.page.locator('#timer').textContent();
  const menuVisible = await menuPause.page.locator('#menu').isVisible();
  const dailyFits = await menuPause.page.locator('#mode-daily').evaluate(node => node.scrollWidth <= node.clientWidth + 1 && node.getBoundingClientRect().height >= 44);
  if (startTimer !== '2:00' || !introHeld) fail(results, engineName + ' start clock', 'timer did not show 2:00');
  else pass(results, engineName + ' start clock');
  if (!menuVisible || menuBefore !== menuAfter) fail(results, engineName + ' menu pause', 'menu missing or timer ran');
  else if (!dailyFits) fail(results, engineName + ' menu pause', 'daily mode wrapped or stayed under 44px');
  else pass(results, engineName + ' menu pause');
  await menuPause.context.close();

  for (const [width, height, landW, landH] of [[375, 667, 667, 375], [390, 664, 844, 390], [430, 932, 932, 430], [412, 915, 915, 412], [375, 600, 812, 375]]) {
    const label = engineName + ' rotate ' + width + 'x' + height;
    const rotated = await openGame(browser, width, height);
    const before = await pageState(rotated.page);
    await rotated.page.setViewportSize({ width: landW, height: landH });
    await rotated.page.waitForTimeout(250);
    const land = await pageState(rotated.page);
    await rotated.page.setViewportSize({ width, height });
    await rotated.page.waitForTimeout(250);
    const back = await pageState(rotated.page);
    if (!before.fit?.inside || !land.fit?.inside || !back.fit?.inside) fail(results, label, 'cube cropped after rotation');
    else if (land.scroll || back.scroll) fail(results, label, 'rotation left the page scrolling');
    else if (Math.min(land.fit?.marginX ?? 0, land.fit?.marginY ?? 0) < 0.04 || Math.min(back.fit?.marginX ?? 0, back.fit?.marginY ?? 0) < 0.04) fail(results, label, 'cube margin too tight after rotation');
    else if (Math.min(land.tileW, land.tileH, back.tileW, back.tileH) < 44) fail(results, label, 'tiles under 44px after rotation');
    else if (!land.bannerVisible || !back.bannerVisible) fail(results, label, 'target banner missing after rotation');
    else pass(results, label);
    await rotated.context.close();
  }

  await browser.close();
}

server.close();

const failed = results.filter(row => !row.ok);
for (const row of results) {
  console.log((row.ok ? 'PASS' : 'FAIL') + '  ' + row.label + (row.reason ? ' — ' + row.reason : ''));
}
console.log(failed.length ? failed.length + ' failed' : 'All ' + results.length + ' phone checks passed');
if (failed.length) process.exit(1);
