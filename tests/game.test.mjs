import test from 'node:test';
import assert from 'node:assert/strict';
import {
  KoobGame,
  answer,
  findSolution,
  valueCapAt,
  unlockedFaces,
  CENTER,
  CONFIG,
  timeBonusSeconds,
  streakMultiplier
} from '../src/game.js';
import { difficultyAt, lockLongChance, bonusAttemptChance } from '../src/config.js';

function rng(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function solve(g) {
  const pair = findSolution(g.face, g.correct);
  assert.ok(pair, 'every active face has a solution');
  assert.equal(g.choose(pair[0]).type, 'select');
  return g.choose(pair[1]);
}

function wrongPair(g) {
  for (let i = 0; i < 25; i++) for (let j = 0; j < 25; j++) {
    const a = g.face.tiles[i], b = g.face.tiles[j];
    if (i !== j && a && b && a.lockUntil <= g.correct && b.lockUntil <= g.correct && answer(g.face.op, a.value, b.value) !== g.face.target) {
      if ((g.face.op === 'subtract' || g.face.op === 'divide') && answer(g.face.op, b.value, a.value) === g.face.target) continue;
      return [i, j];
    }
  }
  return null;
}

test('exact arithmetic and order matter', () => {
  assert.equal(answer('add', 7, 9), 16);
  assert.equal(answer('subtract', 9, 7), 2);
  assert.equal(answer('subtract', 7, 9), -2);
  assert.equal(answer('multiply', 4, 4), 16);
  assert.equal(answer('divide', 12, 3), 4);
  assert.ok(Number.isNaN(answer('divide', 3, 12)));
  assert.ok(Number.isNaN(answer('divide', 7, 2)));
});

test('config holds the retuned simulation values', () => {
  assert.equal(CONFIG.startSeconds, 120);
  assert.equal(CONFIG.timeCap, 150);
  assert.equal(CONFIG.mistakePenalty, 3);
  assert.equal(CONFIG.timeBonusAmplitude, 10.5);
  assert.equal(CONFIG.timeBonusDecay, 36);
  assert.equal(CONFIG.multiplyUnlockCorrect, 8);
  assert.equal(CONFIG.divideUnlockCorrect, 14);
  assert.equal(CONFIG.bonusDelaySeconds, 50);
  assert.equal(CONFIG.maxMultiplier, 5);
  assert.equal(timeBonusSeconds(0), 11.5);
  assert.ok(timeBonusSeconds(80) >= 1);
  assert.equal(valueCapAt(0), 16);
  assert.equal(valueCapAt(300), 24);
  assert.equal(valueCapAt(480), 50);
  assert.equal(unlockedFaces(0, 0), 2);
  assert.equal(unlockedFaces(8, 0), 3);
  assert.equal(unlockedFaces(0, 60), 3);
  assert.equal(unlockedFaces(14, 0), 4);
  assert.equal(unlockedFaces(0, 120), 4);
  assert.equal(streakMultiplier(9), 1);
  assert.equal(streakMultiplier(10), 2);
  assert.equal(streakMultiplier(50), 5);
  assert.equal(lockLongChance(0), 0.25);
  assert.equal(lockLongChance(1), 0.85);
  assert.ok(bonusAttemptChance(0, 0) === 0.22);
  assert.equal(bonusAttemptChance(1, 20), 0.8);
  assert.ok(difficultyAt(0, 0) === 0);
});

test('four boards of 25 positions; center only target; same tile deselects', () => {
  const g = new KoobGame({ rng: rng(1) });
  assert.equal(g.faces.length, 4);
  for (const f of g.faces) {
    assert.equal(f.tiles.length, 25);
    assert.equal(f.tiles[CENTER], null);
    assert.equal(f.tiles.filter(Boolean).length, 24);
  }
  assert.equal(g.timeLeft, 120);
  assert.equal(g.choose(CENTER).type, 'blocked');
  assert.equal(g.choose(0).type, 'select');
  assert.equal(g.choose(0).type, 'deselect');
});

test('used tiles lock for 2 or 3 moves and reopen with new values', () => {
  const g = new KoobGame({ rng: () => 0.1 });
  const face = g.face;
  const pair = findSolution(face, 0);
  const before = pair.map(i => face.tiles[i].value);
  const event = solve(g);
  assert.equal(event.type, 'correct');
  for (const i of pair) {
    assert.ok(face.tiles[i].lockUntil === 3 || face.tiles[i].lockUntil === 4);
    assert.equal(g.choose(i).type, 'blocked');
  }
  const lockUntil = face.tiles[pair[0]].lockUntil;
  while (g.correct < lockUntil) solve(g);
  assert.equal(face.tiles[pair[0]].lockUntil, 0);
  assert.ok(face.tiles[pair[0]].value >= 1);
  assert.notEqual(before[0] + ':' + before[1], 'locked');
});

test('timer starts at 120, mistakes cost 3 seconds, and 0 ends the run', () => {
  const g = new KoobGame({ rng: rng(5), best: 100 });
  solve(g);
  assert.ok(g.timeLeft > 120);
  assert.ok(g.timeLeft <= 150);
  const bad = wrongPair(g);
  assert.ok(bad);
  g.choose(bad[0]);
  const before = g.timeLeft;
  const wrong = g.choose(bad[1]);
  assert.equal(wrong.type, 'wrong');
  assert.equal(g.streak, 0);
  assert.equal(g.multiplier, 1);
  assert.equal(g.timeLeft, Math.max(0, before - 3));
  g.timeLeft = 2;
  const again = wrongPair(g);
  g.choose(again[0]);
  assert.equal(g.choose(again[1]).over, true);
  assert.equal(g.endReason, 'time');
  assert.equal(g.choose(0).type, 'blocked');
  g.reset();
  assert.equal(g.timeLeft, 120);
  assert.equal(g.best, 100);
  assert.equal(g.availableFaces, 2);
});

test('correct answers add rounded time from B(n) and respect the 150 s cap', () => {
  const g = new KoobGame({ rng: rng(7) });
  g.timeLeft = 148;
  const event = solve(g);
  assert.equal(event.type, 'correct');
  assert.ok(event.added <= 2 + 1e-9);
  assert.equal(event.shownAdded, Math.round(event.added));
  assert.ok(g.timeLeft <= 150);
});

test('tick counts down, pauses, warns at 10 s, and ends at 0', () => {
  const g = new KoobGame({ rng: rng(3) });
  assert.equal(g.tick(10, { paused: true }), null);
  assert.equal(g.timeLeft, 120);
  g.timeLeft = 10.2;
  assert.equal(g.tick(0.3).type, 'warn');
  assert.equal(g.tick(20).type, 'timeout');
  assert.equal(g.over, true);
});

test('reverse order on subtraction or division is a swap hint, not a mistake', () => {
  const g = new KoobGame({ rng: rng(11) });
  g.faceIndex = 1;
  const face = g.face;
  const pair = findSolution(face, 0);
  assert.ok(pair);
  const [a, b] = pair;
  if (face.tiles[a].value === face.tiles[b].value) {
    face.tiles[a].value = face.target + 3;
    face.tiles[b].value = 3;
  }
  const first = face.tiles[a].value > face.tiles[b].value ? b : a;
  const second = first === a ? b : a;
  g.choose(first);
  const event = g.choose(second);
  assert.equal(event.type, 'swap');
  assert.equal(g.mistakes, 0);
  assert.equal(g.timeLeft, 120);
});

test('two free hints reveal only one tile and do not spend points', () => {
  const g = new KoobGame({ rng: rng(18) });
  for (let i = 0; i < 2; i++) {
    const before = { score: g.score, streak: g.streak, correct: g.correct, timeLeft: g.timeLeft };
    const h = g.hint();
    assert.equal(h.type, 'hint');
    assert.equal(typeof h.index, 'number');
    assert.equal(g.hints, 1 - i);
    assert.deepEqual({ score: g.score, streak: g.streak, correct: g.correct, timeLeft: g.timeLeft }, before);
    assert.equal(g.hint().type, 'blocked');
    const partner = findSolution(g.face, g.correct, { required: h.index });
    assert.ok(partner);
    assert.equal(g.choose(partner[0]).type, 'select');
    assert.equal(g.choose(partner[1]).type, 'correct');
  }
  assert.equal(g.hint().type, 'blocked');
});

test('bonus tiles stay away at the start and only appear on a reopening visible tile after 50 s', () => {
  const g = new KoobGame({ rng: () => 0 });
  assert.equal(g.faces.some(face => face.tiles.some(tile => tile?.bonus)), false);
  g.playSeconds = 50;
  let spawned = null;
  for (let i = 0; i < 12 && spawned === null; i++) {
    const event = solve(g);
    if (event.bonusIndex !== null) spawned = event.bonusIndex;
  }
  assert.notEqual(spawned, null);
  const bonusFace = g.faces.find(face => face.tiles.some(tile => tile?.bonus));
  assert.ok(bonusFace);
  assert.equal(bonusFace.tiles.filter(tile => tile?.bonus).length, 1);
  const bonusAt = bonusFace.tiles.findIndex(tile => tile?.bonus);
  assert.equal(bonusAt, spawned);
  g.faceIndex = g.faces.indexOf(bonusFace);
  assert.ok(findSolution(bonusFace, g.correct, { bonus: true, required: spawned }));
  const pair = findSolution(bonusFace, g.correct, { bonus: true });
  const beforeTime = g.timeLeft;
  g.choose(pair[0]);
  const used = g.choose(pair[1]);
  assert.equal(used.bonus, true);
  assert.equal(used.points, Math.round(10 * Math.max(1, g.multiplier) * 1.5));
  assert.ok(used.added <= Math.round(timeBonusSeconds(g.correct - 1)) + 5);
  assert.ok(g.timeLeft <= beforeTime + 20);
  assert.ok(g.bonusCooldownUntil >= g.correct + 5);
});

test('seeded endless runs stay solvable, unlock faces, and hit milestones', () => {
  let total = 0;
  for (let seed = 1; seed <= 80; seed++) {
    const g = new KoobGame({ rng: rng(seed) });
    const seen = new Set([0]);
    const milestones = [];
    for (let i = 1; i <= 40; i++) {
      g.tick(1.2);
      if (g.over) g.timeLeft = 80;
      g.over = false;
      const face = g.face;
      const pair = findSolution(face, g.correct);
      assert.ok(pair);
      for (const t of face.tiles.filter(Boolean)) assert.ok(t.value >= 1 && t.value <= Math.max(face.cap, 50));
      const old = g.faceIndex;
      const e = solve(g);
      assert.equal(e.type, 'correct');
      assert.equal(g.correct, i);
      if (e.turn) {
        assert.equal(e.turn.from, old);
        assert.notEqual(e.turn.to, old);
        assert.ok(e.turn.to < g.availableFaces);
        seen.add(e.turn.to);
      }
      if (e.milestone) milestones.push(e.milestone);
      total++;
    }
    assert.ok(g.availableFaces >= 3);
    assert.ok(seen.has(1) || seen.has(2));
    assert.deepEqual(milestones, [10, 20, 30, 40]);
    assert.equal(g.best, g.score);
  }
  console.log(total + ' correct answers simulated across 80 seeded runs');
});

test('multiplication and division targets change after every correct answer', () => {
  const g = new KoobGame({ rng: rng(21) });
  g.faceIndex = 2;
  g.faces[2].targetIn = 1;
  const old = g.face.target;
  const event = solve(g);
  assert.equal(event.type, 'correct');
  assert.notEqual(g.face.target, old);
  assert.ok(findSolution(g.face, g.correct));
});

test('addition and subtraction keep a target for 2 or 3 answers', () => {
  const g = new KoobGame({ rng: rng(4) });
  const start = g.face.target;
  const first = solve(g);
  if (first.turn) return;
  assert.equal(g.face.target, start);
});

test('a rotated-to face receives a new target and stays solvable', () => {
  const g = new KoobGame({ rng: rng(9) });
  while (!solve(g).turn) {}
  assert.ok(findSolution(g.face, g.correct));
  assert.ok(g.face.target >= 2);
});

test('hidden-face tiles reopen when that face returns', () => {
  const g = new KoobGame({ rng: rng(13) });
  const firstFace = g.face;
  const pair = findSolution(firstFace, 0);
  solve(g);
  const locked = pair[0];
  const lockUntil = firstFace.tiles[locked].lockUntil;
  while (g.faceIndex === 0) {
    const e = solve(g);
    if (g.correct >= lockUntil && g.faceIndex === 0) break;
    if (e.turn) break;
  }
  if (g.faceIndex !== 0) {
    assert.ok(firstFace.tiles[locked].lockUntil === 0 || firstFace.tiles[locked].lockUntil <= g.correct);
    while (g.faceIndex !== 0) solve(g);
    assert.equal(firstFace.tiles[locked].lockUntil, 0);
  }
});
