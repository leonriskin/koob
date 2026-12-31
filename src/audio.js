// Soft synthesized sounds and a light procedural loop. No audio files, no network.
import { createHaptics } from './haptics.js';

const STORE_SOUND = 'koob.sound.v1';
const STORE_HAPTIC = 'koob.haptic.v1';
const STORE_MUSIC = 'koob.music.v1';

function readFlag(key, fallback = true) {
  try {
    const value = localStorage.getItem(key);
    if (value === null) return fallback;
    return value !== '0';
  } catch {
    return fallback;
  }
}

function writeFlag(key, on) {
  try { localStorage.setItem(key, on ? '1' : '0'); } catch {}
}

const MELODY = [523.25, 659.25, 587.33, 783.99, 659.25, 587.33, 523.25, 392.00, 440.00, 523.25, 587.33, 659.25, 587.33, 523.25, 493.88, 392.00];
const BASS = [130.81, 146.83, 164.81, 146.83];

export function createAudio() {
  let ctx = null;
  let soundOn = readFlag(STORE_SOUND, true);
  let hapticOn = readFlag(STORE_HAPTIC, true);
  let musicOn = readFlag(STORE_MUSIC, true);
  let adMuted = false;
  let musicPaused = false;
  let idleTimer = 0;
  let musicTimer = 0;
  let nextNote = 0;
  let step = 0;
  let urgency = 0;
  let musicGain = null;
  const haptics = createHaptics({ enabled: hapticOn });
  const pentatonic = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];

  function musicWanted() {
    return musicOn && !adMuted && !musicPaused && !document.hidden;
  }

  function suspendSoon(delay = 700) {
    if (musicWanted()) return;
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      if (ctx && ctx.state === 'running' && !musicWanted()) ctx.suspend().catch(() => {});
    }, delay);
  }

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC({ latencyHint: 'interactive' });
      musicGain = ctx.createGain();
      musicGain.gain.value = 0.028;
      musicGain.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function sleep() {
    stopMusic();
    clearTimeout(idleTimer);
    if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {});
  }

  function tone({ freq, dur = 0.12, type = 'sine', gain = 0.05, slide = 0, delay = 0, dest = null }) {
    if (!soundOn || adMuted) return;
    const audio = ensure();
    if (!audio) return;
    const t0 = audio.currentTime + delay;
    const osc = audio.createOscillator();
    const amp = audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t0 + dur);
    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(amp).connect(dest || audio.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
    osc.onended = () => {
      try { osc.disconnect(); amp.disconnect(); } catch {}
    };
    suspendSoon((delay + dur + 0.2) * 1000);
  }

  function noise({ dur = 0.08, gain = 0.03, hp = 400, delay = 0 }) {
    if (!soundOn || adMuted) return;
    const audio = ensure();
    if (!audio) return;
    const t0 = audio.currentTime + delay;
    const buffer = audio.createBuffer(1, Math.floor(audio.sampleRate * dur), audio.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const src = audio.createBufferSource();
    const filter = audio.createBiquadFilter();
    const amp = audio.createGain();
    src.buffer = buffer;
    filter.type = 'highpass';
    filter.frequency.value = hp;
    amp.gain.setValueAtTime(gain, t0);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter).connect(amp).connect(audio.destination);
    src.start(t0);
    src.onended = () => {
      try { src.disconnect(); filter.disconnect(); amp.disconnect(); } catch {}
    };
    suspendSoon((delay + dur + 0.2) * 1000);
  }

  function click() {
    noise({ dur: 0.028, gain: 0.045, hp: 1400 });
    tone({ freq: 920, dur: 0.045, type: 'triangle', gain: 0.03 });
  }

  function scheduleNote(freq, time, dur, type, gain) {
    if (!ctx || !musicGain) return;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, time);
    amp.gain.setValueAtTime(0.0001, time);
    amp.gain.exponentialRampToValueAtTime(gain, time + 0.03);
    amp.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    osc.connect(amp).connect(musicGain);
    osc.start(time);
    osc.stop(time + dur + 0.02);
    osc.onended = () => {
      try { osc.disconnect(); amp.disconnect(); } catch {}
    };
  }

  function beatSeconds() {
    return 60 / (92 + urgency * 22);
  }

  function pumpMusic() {
    musicTimer = 0;
    if (!musicWanted()) return;
    const audio = ensure();
    if (!audio) return;
    const look = audio.currentTime + 0.18;
    while (nextNote < look) {
      const beat = beatSeconds();
      if (step % 2 === 0) scheduleNote(BASS[Math.floor(step / 4) % BASS.length], nextNote, beat * 1.6, 'sine', 0.55);
      scheduleNote(MELODY[step % MELODY.length], nextNote, beat * 0.85, 'triangle', 0.42);
      nextNote += beat * 0.5;
      step += 1;
    }
    musicTimer = setTimeout(pumpMusic, 60);
  }

  function startMusic() {
    if (!musicWanted() || musicTimer) return;
    const audio = ensure();
    if (!audio) return;
    nextNote = audio.currentTime + 0.04;
    pumpMusic();
  }

  function stopMusic() {
    clearTimeout(musicTimer);
    musicTimer = 0;
  }

  function haptic(kind) {
    haptics.pulse(kind);
  }

  return {
    unlock() {
      ensure();
      if (musicWanted()) startMusic();
    },
    get soundOn() { return soundOn; },
    get hapticOn() { return hapticOn; },
    get musicOn() { return musicOn; },
    setSound(on) { soundOn = Boolean(on); writeFlag(STORE_SOUND, soundOn); },
    setHaptic(on) {
      hapticOn = Boolean(on);
      haptics.setEnabled(hapticOn);
      writeFlag(STORE_HAPTIC, hapticOn);
    },
    setMusic(on) {
      musicOn = Boolean(on);
      writeFlag(STORE_MUSIC, musicOn);
      if (musicWanted()) startMusic();
      else {
        stopMusic();
        suspendSoon(200);
      }
    },
    setMusicPaused(on) {
      musicPaused = Boolean(on);
      if (musicWanted()) startMusic();
      else stopMusic();
    },
    setUrgency(timeLeft, zen) {
      if (zen || !Number.isFinite(timeLeft)) urgency = 0;
      else urgency = Math.max(0, Math.min(1, (24 - timeLeft) / 24));
    },
    sleep,
    setAdMuted(on) {
      adMuted = Boolean(on);
      if (!ctx) return;
      if (adMuted) {
        stopMusic();
        sleep();
      } else if (musicWanted()) startMusic();
    },
    tap() { click(); haptic('tap'); },
    press() { click(); haptic('select'); },
    select() {
      tone({ freq: 659.25, dur: 0.11, type: 'triangle', gain: 0.045 });
      haptic('select');
    },
    correct(streak) {
      const i = Math.max(0, Math.min(pentatonic.length - 1, streak - 1));
      const a = pentatonic[i];
      const b = pentatonic[Math.min(pentatonic.length - 1, i + 2)];
      tone({ freq: a, dur: 0.14, type: 'triangle', gain: 0.055 });
      tone({ freq: b, dur: 0.18, type: 'triangle', gain: 0.05, delay: 0.09 });
      haptic('correct');
    },
    wrong() {
      tone({ freq: 196, dur: 0.2, type: 'sine', gain: 0.045, slide: -30 });
      haptic('wrong');
    },
    warn() { tone({ freq: 880, dur: 0.28, type: 'sine', gain: 0.035 }); },
    bonus() { tone({ freq: 987.77, dur: 0.22, type: 'sine', gain: 0.04 }); tone({ freq: 1318.5, dur: 0.18, type: 'sine', gain: 0.03, delay: 0.08 }); },
    whoosh() { noise({ dur: 0.45, gain: 0.04, hp: 280 }); },
    settle() { haptic('tap'); },
    gameOver(record) {
      stopMusic();
      const notes = record ? [392, 523.25, 659.25, 783.99] : [392, 349.23, 329.63, 261.63];
      notes.forEach((freq, i) => tone({ freq, dur: 0.22, type: 'triangle', gain: 0.045, delay: i * 0.14 }));
    }
  };
}
