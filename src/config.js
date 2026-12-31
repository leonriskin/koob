// All tunable Koob numbers live here so a later simulation pass can retune
// the run without hunting through gameplay or UI code.
export const CONFIG = Object.freeze({
  version: '0.4.0',

  startSeconds: 120,
  timeCap: 150,
  mistakePenalty: 3,
  timeBonusMin: 1,
  timeBonusBase: 1,
  timeBonusAmplitude: 10.5,
  timeBonusDecay: 36,
  warnAtSeconds: 10,

  milestoneEvery: 10,
  milestoneSeconds: 5,
  maxMultiplier: 5,
  basePoints: 10,
  bonusScoreFactor: 1.5,

  hintsPerRun: 2,

  lockMovesShort: 2,
  lockMovesLong: 3,
  lockLongChanceStart: 0.25,
  lockLongChanceEnd: 0.85,

  multiplyUnlockCorrect: 8,
  multiplyUnlockSeconds: 60,
  divideUnlockCorrect: 14,
  divideUnlockSeconds: 120,
  unlockAppearWithin: 2,
  roundMin: 4,
  roundMax: 7,
  firstSubtractRound: 5,
  addSubTargetEveryMin: 2,
  addSubTargetEveryMax: 3,

  startCap: 16,
  holdCap: 24,
  holdCapSeconds: 300,
  lateCap: 50,
  lateCapSeconds: 480,

  difficultyTimeSeconds: 480,
  difficultyCorrect: 36,
  difficultyTimeWeight: 0.55,
  difficultyCorrectWeight: 0.45,

  bonusDelaySeconds: 50,
  bonusCooldownMoves: 6,
  bonusChanceBase: 0.22,
  bonusChancePerDifficulty: 0.08,
  bonusMissBoost: 0.5,
  bonusChanceCap: 0.8,

  multiplyFactorMin: 2,
  divideEasySeconds: 90,
  divideEasyTargetMax: 4,
  divideTargetMax: 12,

  lockFlashMs: 350,
  lockSinkMs: 200,
  lockDigitFadeMs: 120,
  reopenFlipMs: 280,
  reopenHalfMs: 120,
  reopenStaggerMs: 40,
  bonusAppearMs: 350,
  bonusPulseMs: 200,
  bonusSparkMs: 450,
  bonusUsedMs: 800,
  milestoneMs: 1350,
  rotateDelayMs: 350,
  rotationMs: 800,
  rotationReducedMs: 160,
  cameraPullScale: 0.92,
  restTiltX: -14,
  restTiltY: -15
});

export function timeBonusSeconds(correctSoFar) {
  const n = Math.max(0, Number(correctSoFar) || 0);
  const raw = CONFIG.timeBonusBase + CONFIG.timeBonusAmplitude * Math.exp(-n / CONFIG.timeBonusDecay);
  return Math.max(CONFIG.timeBonusMin, raw);
}

export function valueCapAt(playSeconds) {
  const t = Math.max(0, Number(playSeconds) || 0);
  if (t <= CONFIG.holdCapSeconds) {
    const p = CONFIG.holdCapSeconds === 0 ? 1 : t / CONFIG.holdCapSeconds;
    return Math.round(CONFIG.startCap + (CONFIG.holdCap - CONFIG.startCap) * p);
  }
  if (t >= CONFIG.lateCapSeconds) return CONFIG.lateCap;
  const span = CONFIG.lateCapSeconds - CONFIG.holdCapSeconds;
  const p = span === 0 ? 1 : (t - CONFIG.holdCapSeconds) / span;
  return Math.round(CONFIG.holdCap + (CONFIG.lateCap - CONFIG.holdCap) * p);
}

export function difficultyAt(playSeconds, correct) {
  const timePart = Math.min(1, Math.max(0, playSeconds) / CONFIG.difficultyTimeSeconds);
  const answerPart = Math.min(1, Math.max(0, correct) / CONFIG.difficultyCorrect);
  return Math.min(1, CONFIG.difficultyTimeWeight * timePart + CONFIG.difficultyCorrectWeight * answerPart);
}

export function unlockedFaces(correct, playSeconds = 0) {
  const multiply = correct >= CONFIG.multiplyUnlockCorrect || playSeconds >= CONFIG.multiplyUnlockSeconds;
  const divide = correct >= CONFIG.divideUnlockCorrect || playSeconds >= CONFIG.divideUnlockSeconds;
  if (divide) return 4;
  if (multiply) return 3;
  return 2;
}

export function streakMultiplier(streak) {
  return Math.min(CONFIG.maxMultiplier, 1 + Math.floor(Math.max(0, streak) / CONFIG.milestoneEvery));
}

export function lockLongChance(difficulty) {
  const d = Math.min(1, Math.max(0, difficulty));
  return CONFIG.lockLongChanceStart + (CONFIG.lockLongChanceEnd - CONFIG.lockLongChanceStart) * d;
}

export function bonusAttemptChance(difficulty, consecutiveMisses) {
  const d = Math.min(1, Math.max(0, difficulty));
  const misses = Math.max(0, consecutiveMisses);
  const raw = (CONFIG.bonusChanceBase + CONFIG.bonusChancePerDifficulty * d) * (1 + CONFIG.bonusMissBoost * misses);
  return Math.min(CONFIG.bonusChanceCap, raw);
}
