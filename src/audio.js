// Soft synthesized sounds. No audio files, no network.
const STORE_SOUND = 'koob.sound.v1';
const STORE_HAPTIC = 'koob.haptic.v1';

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

export function createAudio() {
  let ctx = null;
  let soundOn = readFlag(STORE_SOUND, true);
  let hapticOn = readFlag(STORE_HAPTIC, true);
  let adMuted = false;
  let idleTimer = 0;
  const pentatonic = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];

  function suspendSoon(delay = 700) {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {});
    }, delay);
  }

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function sleep() {
    clearTimeout(idleTimer);
    if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {});
  }

  function tone({ freq, dur = 0.12, type = 'sine', gain = 0.05, slide = 0, delay = 0 }) {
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
    osc.connect(amp).connect(audio.destination);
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

  function haptic(pattern) {
    if (!hapticOn || typeof navigator.vibrate !== 'function') return;
    try { navigator.vibrate(pattern); } catch {}
  }

  return {
    unlock: ensure,
    get soundOn() { return soundOn; },
    get hapticOn() { return hapticOn; },
    setSound(on) { soundOn = Boolean(on); writeFlag(STORE_SOUND, soundOn); },
    setHaptic(on) { hapticOn = Boolean(on); writeFlag(STORE_HAPTIC, hapticOn); },
    sleep,
    setAdMuted(on) {
      adMuted = Boolean(on);
      if (!ctx) return;
      if (adMuted) sleep();
    },
    tap() { noise({ dur: 0.045, gain: 0.035, hp: 700 }); haptic(8); },
    select() { tone({ freq: 659.25, dur: 0.11, type: 'triangle', gain: 0.045 }); haptic(10); },
    correct(streak) {
      const i = Math.max(0, Math.min(pentatonic.length - 1, streak - 1));
      const a = pentatonic[i];
      const b = pentatonic[Math.min(pentatonic.length - 1, i + 2)];
      tone({ freq: a, dur: 0.14, type: 'triangle', gain: 0.055 });
      tone({ freq: b, dur: 0.18, type: 'triangle', gain: 0.05, delay: 0.09 });
      haptic([12, 30, 16]);
    },
    wrong() { tone({ freq: 196, dur: 0.2, type: 'sine', gain: 0.045, slide: -30 }); haptic(18); },
    warn() { tone({ freq: 880, dur: 0.28, type: 'sine', gain: 0.035 }); },
    bonus() { tone({ freq: 987.77, dur: 0.22, type: 'sine', gain: 0.04 }); tone({ freq: 1318.5, dur: 0.18, type: 'sine', gain: 0.03, delay: 0.08 }); },
    whoosh() { noise({ dur: 0.45, gain: 0.04, hp: 280 }); },
    settle() { haptic(12); },
    gameOver(record) {
      const notes = record ? [392, 523.25, 659.25, 783.99] : [392, 349.23, 329.63, 261.63];
      notes.forEach((freq, i) => tone({ freq, dur: 0.22, type: 'triangle', gain: 0.045, delay: i * 0.14 }));
    }
  };
}
