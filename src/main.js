import { KoobGame, OPERATIONS, CENTER, findSolution } from './game.js?v=0.4.0';
import { CONFIG } from './config.js?v=0.4.0';
import { createEffects } from './effects.js?v=0.4.0';
import { createAudio } from './audio.js?v=0.4.0';

const $ = id => document.getElementById(id);
const bestKey = 'koob.personalBest.v1';
const introKey = 'koob.introSeen.v1';
const WORDS = ['Add', 'Subtract', 'Multiply', 'Divide'];

function readBest() {
  try { return Number(localStorage.getItem(bestKey)) || 0; } catch { return 0; }
}
function saveBest() {
  try { localStorage.setItem(bestKey, String(game.best)); } catch {}
}
function introSeen() {
  try { return localStorage.getItem(introKey) === '1'; } catch { return false; }
}
function markIntro() {
  try { localStorage.setItem(introKey, '1'); } catch {}
}

export function showInterstitialAd() {
  // Future ad SDK hook. Intentionally empty in v0.4.
}
window.showInterstitialAd = showInterstitialAd;

const game = new KoobGame({ best: readBest() });
window.koob = game;

const cube = $('cube');
const tilt = $('tilt');
const perspective = $('perspective');
const shadow = $('cube-shadow');
const rules = $('rules');
const intro = $('intro');
const end = $('end');
const cover = $('board-cover');
const effect = createEffects($('effects'));
const audio = createAudio();
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const panels = [...cube.querySelectorAll('[data-face]')];

let displayed = 0;
let angle = 0;
let busy = false;
let epoch = 0;
let timers = [];
let lastTick = performance.now();
let pendingAd = false;
let flashTimer = 0;

function later(fn, ms) {
  const e = epoch;
  const timer = setTimeout(() => {
    timers = timers.filter(t => t !== timer);
    if (e === epoch) fn();
  }, ms);
  timers.push(timer);
}
function stopTimers() {
  epoch += 1;
  timers.forEach(clearTimeout);
  timers = [];
}

function createPanels() {
  for (const [f, panel] of panels.entries()) {
    panel.setAttribute('aria-label', OPERATIONS[f].title + ' face');
    for (let i = 0; i < 25; i++) {
      if (i === CENTER) {
        const t = document.createElement('div');
        t.className = 'target';
        t.dataset.index = i;
        t.innerHTML = '<span class="op"></span><span class="goal"></span>';
        panel.append(t);
        continue;
      }
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'tile';
      b.dataset.index = i;
      b.innerHTML = '<span class="num"></span><span class="lock-icon" aria-hidden="true"></span><span class="bonus-mark">+50%</span>';
      b.addEventListener('pointerdown', () => {
        if (!b.disabled) b.classList.add('pressed');
      });
      const release = () => b.classList.remove('pressed');
      b.addEventListener('pointerup', release);
      b.addEventListener('pointerleave', release);
      b.addEventListener('click', () => {
        if (!busy && f === displayed && f === game.faceIndex) choose(i);
      });
      panel.append(b);
    }
  }
}

function formatTime(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}
function formatScore(n) {
  return Math.round(n).toLocaleString('en-US');
}

function setAccent(index) {
  const op = OPERATIONS[index];
  document.documentElement.style.setProperty('--accent', op.color);
  document.documentElement.style.setProperty('--accent-deep', getComputedStyle(panels[index]).getPropertyValue('--digit') || op.color);
}

function renderFaces() {
  for (const [f, panel] of panels.entries()) {
    const data = game.faces[f];
    const isActive = f === displayed;
    panel.classList.toggle('is-active', isActive);
    panel.setAttribute('aria-hidden', String(!isActive));
    for (const child of panel.children) {
      const i = Number(child.dataset.index);
      if (i === CENTER) {
        child.querySelector('.op').textContent = OPERATIONS[f].sign;
        child.querySelector('.goal').textContent = data.target;
        child.setAttribute('aria-label', OPERATIONS[f].title + ' target ' + data.target);
        continue;
      }
      const tile = data.tiles[i];
      const locked = tile.lockUntil > game.correct;
      const selected = f === game.faceIndex && game.selected === i;
      const hinted = f === game.faceIndex && game.hinted === i;
      child.querySelector('.num').textContent = tile.value;
      child.classList.toggle('locked', locked);
      child.classList.toggle('selected', selected && !locked);
      child.classList.toggle('bonus', Boolean(tile.bonus && !locked));
      child.classList.toggle('hinted', hinted && !locked);
      child.disabled = !isActive || busy || locked || game.over;
      child.tabIndex = isActive && !child.disabled ? 0 : -1;
      child.setAttribute('aria-pressed', String(selected));
      child.setAttribute('aria-label', locked ? 'Locked tile' : tile.value + (tile.bonus ? ' bonus plus 50 percent' : '') + (hinted ? ' hint' : '') + (selected ? ' selected' : ''));
    }
  }
}

function renderHUD() {
  $('score').textContent = formatScore(game.score);
  $('best').textContent = formatScore(game.best);
  $('timer').textContent = formatTime(game.timeLeft);
  $('timer-fill').style.width = Math.max(0, Math.min(100, game.timeLeft / CONFIG.timeCap * 100)) + '%';
  $('hint-count').textContent = game.hints;
  $('hint').disabled = busy || game.over || game.hints === 0 || game.hinted !== null || rules.open || intro.open;
  $('sound-toggle').textContent = audio.soundOn ? 'Sound on' : 'Sound off';
  $('sound-toggle').setAttribute('aria-pressed', String(audio.soundOn));
  $('haptic-toggle').textContent = audio.hapticOn ? 'Vibration on' : 'Vibration off';
  $('haptic-toggle').setAttribute('aria-pressed', String(audio.hapticOn));
}

function render() {
  setAccent(displayed);
  renderHUD();
  renderFaces();
}

function showDelta(text, minus = false) {
  const el = $('time-delta');
  el.textContent = text;
  el.classList.toggle('minus', minus);
  later(() => { if (el.textContent === text) el.textContent = ''; }, 900);
}

function flashOperator(index) {
  const el = $('op-flash');
  $('op-flash-sign').textContent = OPERATIONS[index].sign;
  $('op-flash-word').textContent = WORDS[index];
  el.hidden = false;
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
  clearTimeout(flashTimer);
  flashTimer = setTimeout(() => {
    el.classList.remove('show');
    el.hidden = true;
  }, reduced.matches ? 200 : 600);
}

function celebrate(milestone) {
  const el = $('celebration');
  $('celebration-kicker').textContent = milestone + ' correct';
  $('celebration-mult').textContent = '×' + game.multiplier;
  el.hidden = false;
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
  later(() => { el.classList.remove('show'); el.hidden = true; }, reduced.matches ? 400 : CONFIG.milestoneMs);
}

function midpoint(el) {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

function animateLock(panel, indices) {
  indices.forEach(i => panel.children[i].classList.add('flash'));
  later(() => {
    indices.forEach(i => {
      const el = panel.children[i];
      el.classList.remove('flash');
      el.classList.add('locking');
    });
  }, reduced.matches ? 40 : CONFIG.lockFlashMs);
}

function animateReopen(panel, indices, bonusIndex) {
  indices.forEach((i, n) => {
    later(() => {
      const el = panel.children[i];
      el.classList.remove('locking', 'flash');
      el.classList.add(i === bonusIndex ? 'bonus-appear' : 'reopen');
      later(() => el.classList.remove('reopen', 'bonus-appear'), 560);
    }, reduced.matches ? 0 : n * CONFIG.reopenStaggerMs);
  });
}

function choose(index) {
  audio.unlock();
  const panel = panels[displayed];
  const event = game.choose(index);
  if (event.type === 'blocked') return;
  if (event.type === 'select') {
    audio.select();
    renderFaces();
    renderHUD();
    $('equation').textContent = '';
    return;
  }
  if (event.type === 'deselect') {
    audio.tap();
    renderFaces();
    return;
  }

  const els = event.indices.map(i => panel.children[i]);
  const { a, b, result } = event.expression;
  const sign = OPERATIONS[displayed].sign;
  const expr = a + ' ' + sign + ' ' + b + ' = ' + (Number.isFinite(result) ? result : '—');
  $('equation').textContent = expr;
  $('equation').classList.toggle('wrong', event.type === 'wrong' || event.type === 'swap');

  if (event.type === 'swap') {
    audio.tap();
    els.forEach(el => el.classList.add('shake'));
    later(() => els.forEach(el => el.classList.remove('shake')), 240);
    $('equation').textContent = 'Swap the order';
    render();
    return;
  }

  if (event.type === 'wrong') {
    audio.wrong();
    els.forEach(el => el.classList.add('shake'));
    later(() => els.forEach(el => el.classList.remove('shake')), 240);
    showDelta('−' + event.penalty + ' s', true);
    saveBest();
    render();
    if (event.over) {
      busy = true;
      later(showEnd, 420);
    }
    return;
  }

  audio.correct(game.streak);
  saveBest();
  els.forEach(el => el.classList.add('pop'));
  later(() => els.forEach(el => el.classList.remove('pop')), 320);
  showDelta('+' + event.shownAdded + ' s');
  animateLock(panel, event.indices);
  if (event.reopened?.length) animateReopen(panel, event.reopened, event.bonusIndex);
  if (event.bonus) {
    effect.fireworks(midpoint(panel.children[CENTER]));
    audio.bonus();
  }
  if (event.bonusIndex !== null) {
    later(() => {
      const tile = panel.children[event.bonusIndex];
      if (tile) effect.sparks(midpoint(tile));
      audio.bonus();
    }, reduced.matches ? 0 : 280);
  }
  if (event.milestone) {
    celebrate(event.milestone);
    effect.confetti();
  }
  render();
  if (event.turn) {
    busy = true;
    renderFaces();
    later(() => turn(event.turn), reduced.matches ? 80 : CONFIG.rotateDelayMs);
  }
}

function easeInOut(t) {
  return t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2;
}

function turn(move) {
  const steps = move.steps || 1;
  const from = angle;
  const to = angle - steps * 90;
  const duration = reduced.matches ? CONFIG.rotationReducedMs : CONFIG.rotationMs;
  const start = performance.now();
  const outgoing = panels[displayed];
  outgoing.classList.add('is-outgoing');
  audio.whoosh();
  busy = true;

  function frame(now) {
    const t = Math.min(1, (now - start) / duration);
    const eased = reduced.matches ? t : easeInOut(t);
    const overshoot = reduced.matches ? 0 : Math.sin(Math.min(1, t) * Math.PI) * -2.5;
    const current = from + (to - from) * eased + overshoot;
    cube.style.transform = 'rotateY(' + current + 'deg)';
    const pull = reduced.matches ? 1 : 1 - (1 - CONFIG.cameraPullScale) * Math.sin(t * Math.PI);
    perspective.style.transform = 'scale(' + pull + ')';
    shadow.style.transform = 'translateX(' + (6 + Math.sin(t * Math.PI) * 8) + '%) scaleX(' + (1 + Math.sin(t * Math.PI) * 0.18) + ')';
    if (t < 1) {
      requestAnimationFrame(frame);
      return;
    }
    angle = to;
    cube.style.transform = 'rotateY(' + angle + 'deg)';
    perspective.style.transform = 'scale(1)';
    shadow.style.transform = 'translateX(6%)';
    outgoing.classList.remove('is-outgoing');
    displayed = move.to;
    busy = false;
    audio.settle();
    $('equation').textContent = '';
    render();
    flashOperator(displayed);
    if (move.reopened?.length) animateReopen(panels[displayed], move.reopened, move.bonusIndex);
    if (move.bonusIndex !== null && move.bonusIndex !== undefined) {
      later(() => {
        const tile = panels[displayed].children[move.bonusIndex];
        if (tile) effect.sparks(midpoint(tile));
      }, 280);
    }
    if (game.over) showEnd();
  }
  requestAnimationFrame(frame);
}

function showEnd() {
  const record = game.score > 0 && game.score >= game.best && game.score > readBest();
  saveBest();
  $('end-score').textContent = formatScore(game.score);
  $('end-best').textContent = formatScore(game.best);
  $('end-note').textContent = game.score > 0 && game.score === game.best ? 'New personal best.' : '';
  audio.gameOver(game.score > 0 && game.score === game.best);
  pendingAd = true;
  end.showModal();
}

function hideBoard(hide) {
  document.body.classList.toggle('rules-open', hide);
  cover.hidden = !hide;
}

function openRules() {
  hideBoard(true);
  rules.showModal();
}
function closeRules() {
  rules.close();
  hideBoard(false);
}

function reset() {
  if (pendingAd) {
    showInterstitialAd();
    pendingAd = false;
  }
  stopTimers();
  effect.clear();
  if (end.open) end.close();
  if (rules.open) rules.close();
  hideBoard(false);
  game.reset();
  displayed = 0;
  angle = 0;
  busy = false;
  cube.style.transform = 'rotateY(0deg)';
  perspective.style.transform = 'scale(1)';
  $('equation').textContent = '';
  $('time-delta').textContent = '';
  lastTick = performance.now();
  render();
}

function tick() {
  const now = performance.now();
  const dt = (now - lastTick) / 1000;
  lastTick = now;
  const paused = busy || rules.open || intro.open || end.open || document.hidden;
  const event = game.tick(dt, { paused });
  if (!paused) renderHUD();
  if (event?.type === 'warn') audio.warn();
  if (event?.type === 'timeout') {
    busy = true;
    render();
    showEnd();
  }
  requestAnimationFrame(tick);
}

$('hint').addEventListener('click', () => {
  audio.unlock();
  if (busy || rules.open || end.open || intro.open) return;
  const event = game.hint();
  if (event.type !== 'hint') return;
  audio.tap();
  render();
});
$('again').addEventListener('click', reset);
$('help').addEventListener('click', openRules);
$('close-rules').addEventListener('click', closeRules);
$('show-intro').addEventListener('click', () => {
  rules.close();
  intro.showModal();
});
$('close-intro').addEventListener('click', () => {
  markIntro();
  intro.close();
  hideBoard(false);
  lastTick = performance.now();
});
intro.addEventListener('cancel', e => {
  e.preventDefault();
  markIntro();
  intro.close();
  hideBoard(false);
});
intro.addEventListener('click', e => {
  if (e.target === intro) {
    markIntro();
    intro.close();
    hideBoard(false);
  }
});
rules.addEventListener('close', () => hideBoard(false));
end.addEventListener('cancel', e => e.preventDefault());
$('sound-toggle').addEventListener('click', () => { audio.setSound(!audio.soundOn); renderHUD(); });
$('haptic-toggle').addEventListener('click', () => { audio.setHaptic(!audio.hapticOn); renderHUD(); });
document.addEventListener('visibilitychange', () => { lastTick = performance.now(); });
addEventListener('keydown', e => {
  if (e.key === 'Escape' && !rules.open && !end.open && !intro.open && !busy) {
    game.cancel();
    renderFaces();
  }
});

createPanels();
render();
if (!introSeen()) {
  hideBoard(true);
  intro.showModal();
}
requestAnimationFrame(tick);

// Keep a tiny unused import honest for tests that inspect the module graph.
void findSolution;
void tilt;
