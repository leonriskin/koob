// Monte Carlo of Koob v0.6.0 using the real game rules.
import { KoobGame, findSolution } from '../src/game.js';
import { CONFIG } from '../src/config.js';

const profiles = {
  weak: { name: 'weak kid', base: 11, err: 0.17, mul: { add: 1, subtract: 1.35, multiply: 1.55, divide: 1.7 } },
  kid: { name: 'average kid', base: 8.5, err: 0.11, mul: { add: 1, subtract: 1.28, multiply: 1.45, divide: 1.6 } },
  adult: { name: 'average adult', base: 4.5, err: 0.05, mul: { add: 1, subtract: 1.15, multiply: 1.25, divide: 1.35 } },
  expert: { name: 'fast adult', base: 2.5, err: 0.015, mul: { add: 1, subtract: 1.08, multiply: 1.12, divide: 1.18 } }
};

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

function think(profile, op, rng) {
  const jitter = 0.75 + rng() * 0.5;
  return profile.base * profile.mul[op] * jitter;
}

function play(profile, seed) {
  const rng = mulberry32(seed);
  const game = new KoobGame({ rng });
  let guard = 0;
  while (!game.over && guard++ < 4000) {
    const pair = findSolution(game.face, game.correct);
    if (!pair) break;
    const seconds = think(profile, game.face.op, rng);
    const tick = game.tick(seconds);
    if (tick?.over) break;
    if (rng() < profile.err) {
      const usable = game.face.tiles.flatMap((tile, i) => tile && tile.lockUntil <= game.correct ? [i] : []);
      if (usable.length >= 2) {
        let a = usable[Math.floor(rng() * usable.length)];
        let b = usable[Math.floor(rng() * usable.length)];
        if (a === b) b = usable[(usable.indexOf(a) + 1) % usable.length];
        game.choose(a);
        const wrong = game.choose(b);
        if (wrong.type === 'correct') continue;
      }
    } else {
      game.choose(pair[0]);
      game.choose(pair[1]);
    }
  }
  return { time: game.playSeconds, correct: game.correct, score: game.score };
}

function percentile(values, p) {
  const sorted = [...values].sort((a, b) => a - b);
  const i = Math.min(sorted.length - 1, Math.max(0, Math.round((sorted.length - 1) * p)));
  return sorted[i];
}

const runs = Number(process.argv[2] || 250);
const table = [];
for (const [key, profile] of Object.entries(profiles)) {
  const times = [];
  const corrects = [];
  for (let i = 0; i < runs; i++) {
    const result = play(profile, 1000 + i * 17 + key.length * 91);
    times.push(result.time);
    corrects.push(result.correct);
  }
  table.push({
    profile: profile.name,
    p10s: Math.round(percentile(times, 0.1)),
    p50s: Math.round(percentile(times, 0.5)),
    p90s: Math.round(percentile(times, 0.9)),
    p10c: Math.round(percentile(corrects, 0.1)),
    p50c: Math.round(percentile(corrects, 0.5)),
    p90c: Math.round(percentile(corrects, 0.9)),
    under2: times.filter(t => t < 120).length / times.length
  });
}

console.log(JSON.stringify({
  startSeconds: CONFIG.startSeconds,
  timeCap: CONFIG.timeCap,
  mistakePenalty: CONFIG.mistakePenalty,
  bonus: [CONFIG.timeBonusBase, CONFIG.timeBonusAmplitude, CONFIG.timeBonusDecay, CONFIG.timeBonusMin],
  runs,
  table
}, null, 2));
