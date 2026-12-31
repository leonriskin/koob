// Koob: pure arithmetic, timer, and progression. No DOM, clock, or rendering.
import {
  CONFIG,
  timeBonusSeconds,
  valueCapAt,
  unlockedFaces,
  streakMultiplier,
  difficultyAt,
  lockLongChance,
  bonusAttemptChance
} from './config.js';

export {
  CONFIG,
  timeBonusSeconds,
  valueCapAt,
  unlockedFaces,
  streakMultiplier,
  difficultyAt
};

export const OPERATIONS = [
  { id: 'add', sign: '+', title: 'Addition', color: '#2f8a57' },
  { id: 'subtract', sign: '−', title: 'Subtraction', color: '#2f6fbf' },
  { id: 'multiply', sign: '×', title: 'Multiplication', color: '#d07a22' },
  { id: 'divide', sign: '÷', title: 'Division', color: '#7a4fb0' }
];
export const CENTER = 12;

const int = (rng, lo, hi) => lo + Math.floor(rng() * (hi - lo + 1));
const pick = (rng, list) => list[int(rng, 0, list.length - 1)];

export function answer(op, a, b) {
  switch (op) {
    case 'add': return a + b;
    case 'subtract': return a - b;
    case 'multiply': return a * b;
    case 'divide': return b !== 0 && a % b === 0 ? a / b : NaN;
    default: return NaN;
  }
}

export function pairsFor(op, target, cap) {
  const result = [];
  for (let a = 1; a <= cap; a++) for (let b = 1; b <= cap; b++) {
    if (answer(op, a, b) === target) result.push([a, b]);
  }
  return result;
}

function dynamicTarget(op) { return op === 'multiply' || op === 'divide'; }
function orderedOp(op) { return op === 'subtract' || op === 'divide'; }

export function usable(tile, move) {
  return Boolean(tile) && tile.lockUntil <= move;
}

export function findSolution(face, move, { bonus = false, required = null } = {}) {
  for (let i = 0; i < 25; i++) {
    const a = face.tiles[i];
    if (!usable(a, move)) continue;
    for (let j = 0; j < 25; j++) {
      const b = face.tiles[j];
      if (i === j || !usable(b, move)) continue;
      if (required !== null && i !== required && j !== required) continue;
      if (bonus && !a.bonus && !b.bonus) continue;
      if (answer(face.op, a.value, b.value) === face.target) return [i, j];
    }
  }
  return null;
}

function shuffle(list, rng) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = int(rng, 0, i);
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

function randomValue(face, rng) {
  return int(rng, 1, Math.max(1, face.cap));
}

function addTarget(cap, rng, previous) {
  const lo = Math.max(4, Math.min(cap, 8));
  const hi = Math.max(lo, Math.min(cap * 2 - 1, cap + 8));
  const choices = [];
  for (let n = lo; n <= hi; n++) if (n !== previous) choices.push(n);
  return pick(rng, choices.length ? choices : [lo]);
}

function subtractTarget(cap, rng, previous) {
  const hi = Math.max(2, Math.min(12, cap - 2));
  const choices = [];
  for (let n = 2; n <= hi; n++) if (n !== previous) choices.push(n);
  return pick(rng, choices.length ? choices : [2]);
}

function multiplyTarget(cap, rng, previous) {
  const hi = Math.max(CONFIG.multiplyFactorMin, Math.min(cap, Math.max(12, Math.round(cap * 0.9))));
  for (let attempt = 0; attempt < 48; attempt++) {
    const a = int(rng, CONFIG.multiplyFactorMin, hi);
    const b = int(rng, CONFIG.multiplyFactorMin, hi);
    const product = a * b;
    if (product !== previous && product >= 6) return product;
  }
  return Math.max(6, Math.min(cap * cap, (previous || 6) + 2));
}

function divideTarget(cap, playSeconds, rng, previous) {
  const easy = playSeconds < CONFIG.divideEasySeconds;
  const hi = easy
    ? Math.max(2, Math.min(CONFIG.divideEasyTargetMax, Math.floor(cap / 3) || 2))
    : Math.max(3, Math.min(CONFIG.divideTargetMax, Math.floor(cap / 3) || 3));
  const choices = [];
  for (let n = 2; n <= hi; n++) if (n !== previous) choices.push(n);
  return pick(rng, choices.length ? choices : [2]);
}

function targetFor(op, cap, playSeconds, rng, previous = null) {
  if (op === 'add') return addTarget(cap, rng, previous);
  if (op === 'subtract') return subtractTarget(cap, rng, previous);
  if (op === 'multiply') return multiplyTarget(cap, rng, previous);
  return divideTarget(cap, playSeconds, rng, previous);
}

function plantPair(face, move, rng, indices) {
  const free = indices ?? face.tiles.flatMap((tile, i) => usable(tile, move) ? [i] : []);
  if (free.length < 2) return null;
  const options = pairsFor(face.op, face.target, face.cap);
  if (!options.length) return null;
  const pair = pick(rng, options);
  const [i, j] = shuffle([...free], rng);
  face.tiles[i].value = pair[0];
  face.tiles[j].value = pair[1];
  return [i, j];
}

function unlockUntilFree(face, move, needed = 2) {
  const locked = face.tiles
    .map((tile, i) => tile && tile.lockUntil > move ? [i, tile.lockUntil] : null)
    .filter(Boolean)
    .sort((a, b) => a[1] - b[1]);
  let free = face.tiles.filter(tile => usable(tile, move)).length;
  const opened = [];
  for (const [i] of locked) {
    if (free >= needed) break;
    face.tiles[i].lockUntil = 0;
    opened.push(i);
    free++;
  }
  return opened;
}

function bonusIndex(face, move) {
  return face.tiles.findIndex(tile => usable(tile, move) && tile.bonus);
}

function ensureBonusPair(face, move, rng) {
  const index = bonusIndex(face, move);
  if (index < 0) return [];
  if (findSolution(face, move, { bonus: true, required: index })) return [];
  const partners = face.tiles.flatMap((tile, i) => usable(tile, move) && i !== index ? [i] : []);
  if (!partners.length) return [];
  const options = pairsFor(face.op, face.target, face.cap);
  if (!options.length) return [];
  const pair = pick(rng, options);
  const partner = pick(rng, partners);
  face.tiles[index].value = pair[0];
  face.tiles[partner].value = pair[1];
  return [index, partner];
}

function ensureSolvable(face, move, rng) {
  const changed = [];
  if (face.tiles.filter(tile => usable(tile, move)).length < 2) {
    changed.push(...unlockUntilFree(face, move, 2));
  }
  if (!findSolution(face, move)) {
    const planted = plantPair(face, move, rng);
    if (planted) changed.push(...planted);
  }
  changed.push(...ensureBonusPair(face, move, rng));
  if (!findSolution(face, move)) {
    const planted = plantPair(face, move, rng);
    if (planted) changed.push(...planted);
  }
  return [...new Set(changed)];
}

function makeTile() {
  return { value: 1, lockUntil: 0, bonus: false };
}

function makeFace(op, cap, playSeconds, rng) {
  const face = {
    op,
    cap,
    target: targetFor(op, cap, playSeconds, rng),
    targetIn: dynamicTarget(op) ? 1 : int(rng, CONFIG.addSubTargetEveryMin, CONFIG.addSubTargetEveryMax),
    tiles: Array.from({ length: 25 }, (_, i) => i === CENTER ? null : makeTile())
  };
  for (const tile of face.tiles) if (tile) tile.value = randomValue(face, rng);
  const slots = shuffle(face.tiles.flatMap((tile, i) => tile ? [i] : []), rng);
  const plants = dynamicTarget(op) ? 3 : 5;
  for (let i = 0; i < plants * 2; i += 2) plantPair(face, 0, rng, slots.slice(i, i + 2));
  ensureSolvable(face, 0, rng);
  return face;
}

function roundLength(rng, faceIndex, correct) {
  if (faceIndex === 1 && correct <= 7) return CONFIG.firstSubtractRound;
  return int(rng, CONFIG.roundMin, CONFIG.roundMax);
}

function cubeHasBonus(faces) {
  return faces.some(face => face.tiles.some(tile => tile?.bonus));
}

function nextUnlockedFace(from, available) {
  return (from + 1) % available;
}

export class KoobGame {
  constructor({ rng = Math.random, best = 0 } = {}) {
    this.rng = rng;
    this.best = Number.isFinite(best) ? Math.max(0, Math.floor(best)) : 0;
    this.reset();
  }

  reset() {
    this.correct = 0;
    this.mistakes = 0;
    this.score = 0;
    this.streak = 0;
    this.longest = 0;
    this.multiplier = 1;
    this.timeLeft = CONFIG.startSeconds;
    this.playSeconds = 0;
    this.warned = false;
    this.lastAvailable = 2;
    this.pendingUnlock = null;
    this.faceIndex = 0;
    this.round = 1;
    this.remaining = roundLength(this.rng, 0, 0);
    this.selected = null;
    this.over = false;
    this.hints = CONFIG.hintsPerRun;
    this.hinted = null;
    this.endReason = null;
    this.bonusCooldownUntil = 0;
    this.bonusMisses = 0;
    this.faces = OPERATIONS.map(({ id }) => makeFace(id, valueCapAt(0), 0, this.rng));
  }

  get face() { return this.faces[this.faceIndex]; }
  get cap() { return valueCapAt(this.playSeconds); }
  get availableFaces() { return unlockedFaces(this.correct, this.playSeconds); }
  get difficulty() { return difficultyAt(this.playSeconds, this.correct); }

  addTime(seconds) {
    const before = this.timeLeft;
    this.timeLeft = Math.min(CONFIG.timeCap, this.timeLeft + Math.max(0, seconds));
    return this.timeLeft - before;
  }

  refreshCaps() {
    const cap = this.cap;
    for (const face of this.faces) {
      if (face.cap !== cap) face.cap = cap;
    }
  }

  noteUnlocks() {
    const count = this.availableFaces;
    if (count > this.lastAvailable) {
      this.pendingUnlock = count - 1;
      this.remaining = Math.min(this.remaining, CONFIG.unlockAppearWithin);
    }
  }

  chooseLockMoves() {
    return this.rng() < lockLongChance(this.difficulty) ? CONFIG.lockMovesLong : CONFIG.lockMovesShort;
  }

  reopenFace(faceIndex) {
    const face = this.faces[faceIndex];
    const reopened = [];
    for (let i = 0; i < 25; i++) {
      const tile = face.tiles[i];
      if (tile && tile.lockUntil > 0 && tile.lockUntil <= this.correct) {
        tile.lockUntil = 0;
        tile.bonus = false;
        tile.value = randomValue(face, this.rng);
        reopened.push(i);
      }
    }
    return reopened;
  }

  maybeSpawnBonus(reopened) {
    if (this.playSeconds < CONFIG.bonusDelaySeconds) return null;
    if (this.correct < this.bonusCooldownUntil) return null;
    if (cubeHasBonus(this.faces)) return null;
    if (!reopened.length) return null;
    const chance = bonusAttemptChance(this.difficulty, this.bonusMisses);
    if (this.rng() > chance) {
      this.bonusMisses += 1;
      return null;
    }
    const index = pick(this.rng, reopened);
    this.face.tiles[index].bonus = true;
    this.bonusMisses = 0;
    return index;
  }

  maybeChangeTarget(face) {
    if (dynamicTarget(face.op)) {
      face.target = targetFor(face.op, face.cap, this.playSeconds, this.rng, face.target);
      face.targetIn = 1;
      return face.target;
    }
    face.targetIn -= 1;
    if (face.targetIn > 0) return null;
    face.target = targetFor(face.op, face.cap, this.playSeconds, this.rng, face.target);
    face.targetIn = int(this.rng, CONFIG.addSubTargetEveryMin, CONFIG.addSubTargetEveryMax);
    return face.target;
  }

  choose(index) {
    if (this.over || !Number.isInteger(index) || index < 0 || index > 24 || !usable(this.face.tiles[index], this.correct)) {
      return { type: 'blocked' };
    }
    if (this.selected === index) {
      this.selected = null;
      return { type: 'deselect' };
    }
    if (this.selected === null) {
      if (this.hinted !== null && this.hinted !== index) this.hinted = null;
      this.selected = index;
      return { type: 'select', index };
    }

    const first = this.selected;
    const second = index;
    const face = this.face;
    const a = face.tiles[first].value;
    const b = face.tiles[second].value;
    this.selected = null;
    this.hinted = null;
    const result = answer(face.op, a, b);
    const expression = { a, b, op: face.op, target: face.target, result };

    if (result !== face.target) {
      if (orderedOp(face.op) && answer(face.op, b, a) === face.target) {
        return { type: 'swap', indices: [first, second], expression };
      }
      this.mistakes += 1;
      this.streak = 0;
      this.multiplier = 1;
      this.timeLeft = Math.max(0, this.timeLeft - CONFIG.mistakePenalty);
      if (this.timeLeft <= 0) {
        this.over = true;
        this.endReason = 'time';
      }
      return {
        type: 'wrong',
        indices: [first, second],
        expression,
        penalty: CONFIG.mistakePenalty,
        over: this.over
      };
    }

    const n = this.correct;
    this.correct += 1;
    this.streak += 1;
    this.longest = Math.max(this.longest, this.streak);
    this.multiplier = streakMultiplier(this.streak);
    this.remaining -= 1;
    this.noteUnlocks();

    const bonus = Boolean(face.tiles[first].bonus || face.tiles[second].bonus);
    let points = CONFIG.basePoints * this.multiplier;
    if (bonus) {
      points = Math.round(points * CONFIG.bonusScoreFactor);
      this.bonusCooldownUntil = this.correct + CONFIG.bonusCooldownMoves;
    }
    this.score += points;
    this.best = Math.max(this.best, this.score);

    let added = this.addTime(timeBonusSeconds(n));
    const milestone = this.correct % CONFIG.milestoneEvery === 0 ? this.correct : 0;
    if (milestone) added += this.addTime(CONFIG.milestoneSeconds);

    const lockMoves = [this.chooseLockMoves(), this.chooseLockMoves()];
    [first, second].forEach((tileIndex, i) => {
      face.tiles[tileIndex].lockUntil = this.correct + lockMoves[i];
      face.tiles[tileIndex].bonus = false;
    });

    this.refreshCaps();
    const reopened = this.reopenFace(this.faceIndex);
    const bonusIndexSpawned = this.maybeSpawnBonus(reopened);
    const newTarget = this.maybeChangeTarget(face);
    const repair = ensureSolvable(face, this.correct, this.rng);

    const event = {
      type: 'correct',
      indices: [first, second],
      expression,
      points,
      bonus,
      added,
      shownAdded: Math.round(added),
      milestone,
      newTarget,
      lockMoves,
      changes: [...new Set([...reopened, ...repair])],
      reopened,
      bonusIndex: bonusIndexSpawned,
      turn: null,
      over: false
    };

    if (this.remaining <= 0) event.turn = this.rotate();
    else if (!findSolution(face, this.correct)) ensureSolvable(face, this.correct, this.rng);
    event.over = this.over;
    return event;
  }

  rotate() {
    const previous = this.faceIndex;
    this.noteUnlocks();
    const count = this.availableFaces;
    let next;
    let newOperation = false;
    if (this.pendingUnlock !== null && this.pendingUnlock < count) {
      next = this.pendingUnlock;
      newOperation = true;
      this.pendingUnlock = null;
    } else {
      next = nextUnlockedFace(previous, count);
    }
    this.lastAvailable = count;
    this.faceIndex = next;
    this.round += 1;
    this.remaining = roundLength(this.rng, next, this.correct);
    this.refreshCaps();
    const reopened = this.reopenFace(next);
    const bonusIndexSpawned = this.maybeSpawnBonus(reopened);
    const face = this.face;
    face.target = targetFor(face.op, face.cap, this.playSeconds, this.rng, face.target);
    face.targetIn = dynamicTarget(face.op)
      ? 1
      : int(this.rng, CONFIG.addSubTargetEveryMin, CONFIG.addSubTargetEveryMax);
    const repair = ensureSolvable(face, this.correct, this.rng);
    return {
      from: previous,
      to: next,
      newOperation,
      reopened,
      bonusIndex: bonusIndexSpawned,
      changes: [...new Set([...reopened, ...repair])],
      steps: (next - previous + 4) % 4 || 4
    };
  }

  hint() {
    if (this.over || this.hints <= 0 || this.hinted !== null) return { type: 'blocked' };
    const pair = findSolution(this.face, this.correct, { bonus: true }) || findSolution(this.face, this.correct);
    if (!pair) return { type: 'blocked' };
    this.hints -= 1;
    this.selected = null;
    this.hinted = pair[0];
    return { type: 'hint', index: pair[0], remaining: this.hints };
  }

  tick(seconds, { paused = false } = {}) {
    if (this.over || paused || !Number.isFinite(seconds) || seconds <= 0) return null;
    this.playSeconds += seconds;
    this.refreshCaps();
    this.noteUnlocks();
    this.timeLeft = Math.max(0, this.timeLeft - seconds);
    if (this.timeLeft <= 0) {
      this.over = true;
      this.endReason = 'time';
      this.selected = null;
      this.hinted = null;
      return { type: 'timeout', over: true };
    }
    if (!this.warned && this.timeLeft <= CONFIG.warnAtSeconds) {
      this.warned = true;
      return { type: 'warn' };
    }
    return null;
  }

  cancel() {
    this.selected = null;
    this.hinted = null;
  }
}
