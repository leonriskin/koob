import test from 'node:test';
import assert from 'node:assert/strict';
import { KoobGame, findSolution, distinctPairCount, answer } from '../src/game.js';

function rng(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function freeIndexes(game) {
  return game.face.tiles.flatMap((tile, i) => tile && tile.lockUntil <= game.correct ? [i] : []);
}

function assertPlayable(game, label) {
  if (game.over) return;
  const free = freeIndexes(game);
  assert.ok(free.length >= 2, label + ' left fewer than 2 open tiles');
  assert.ok(findSolution(game.face, game.correct), label + ' has no valid pair');
  const pairs = distinctPairCount(game.face, game.correct);
  if (game.correct < 15) assert.ok(pairs >= 2, label + ' early board has ' + pairs + ' pairs');
  else assert.ok(pairs >= 1, label + ' late board has ' + pairs + ' pairs');
}

test('thousands of random games always keep a tappable pair', () => {
  let games = 0;
  let taps = 0;
  for (let seed = 1; seed <= 1200; seed++) {
    const game = new KoobGame({ rng: rng(seed * 17), maxSize: seed % 5 === 0 ? 5 : 7 });
    const roll = rng(seed * 91);
    games += 1;
    for (let step = 0; step < 40 && !game.over; step++) {
      game.timeLeft = 90;
      game.over = false;
      assertPlayable(game, 'seed ' + seed + ' step ' + step);
      const free = freeIndexes(game);
      if (roll() < 0.22 && free.length >= 2) {
        const a = free[Math.floor(roll() * free.length)];
        let b = free[Math.floor(roll() * free.length)];
        if (a === b) b = free[(free.indexOf(a) + 1) % free.length];
        game.choose(a);
        const event = game.choose(b);
        taps += 2;
        if (event.type === 'correct' && event.turn) {
          game.choose(free[0]);
          taps += 1;
        }
      } else {
        const pair = findSolution(game.face, game.correct);
        game.choose(pair[0]);
        const event = game.choose(pair[1]);
        taps += 2;
        if (event.turn) {
          const lockedTap = game.face.tiles.findIndex(tile => tile && tile.lockUntil > game.correct);
          if (lockedTap >= 0) {
            assert.equal(game.choose(lockedTap).type, 'blocked');
            taps += 1;
          }
        }
      }
      if (game.face.op === 'subtract' || game.face.op === 'divide') {
        const pair = findSolution(game.face, game.correct);
        if (pair && answer(game.face.op, game.face.tiles[pair[1]].value, game.face.tiles[pair[0]].value) === game.face.target) {
          game.choose(pair[1]);
          game.choose(pair[0]);
          taps += 2;
        }
      }
    }
  }
  assert.ok(games >= 1200);
  assert.ok(taps >= 20000);
});
