// Petits sons synthétisés (aucun fichier audio) et vibrations.

let ctx = null;
let enabled = true;
let vibrateOn = true;

export function configure({ sound, vibrate }) { enabled = sound; vibrateOn = vibrate; }

function ac() {
  if (!ctx) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    ctx = new C();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, start, dur, { type = 'sine', gain = 0.18, slide = 0 } = {}) {
  const a = ac(); if (!a) return;
  const t0 = a.currentTime + start;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(a.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.05);
}

function noise(start, dur, gain = 0.2, lowpass = 1800) {
  const a = ac(); if (!a) return;
  const len = Math.floor(a.sampleRate * dur);
  const buf = a.createBuffer(1, len, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = a.createBufferSource();
  src.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = lowpass;
  const g = a.createGain();
  g.gain.value = gain;
  src.connect(f).connect(g).connect(a.destination);
  src.start(a.currentTime + start);
}

const SOUNDS = {
  tap: () => tone(660, 0, 0.06, { type: 'triangle', gain: 0.08 }),
  lift: () => { noise(0, 0.18, 0.12, 2400); tone(520, 0.05, 0.16, { type: 'triangle', gain: 0.1, slide: 380 }); },
  plat: () => tone(784, 0, 0.12, { type: 'triangle', gain: 0.12 }),
  truffe: () => { tone(660, 0, 0.14, { type: 'triangle' }); tone(990, 0.12, 0.22, { type: 'triangle' }); tone(1320, 0.26, 0.3, { type: 'sine', gain: 0.12 }); },
  sale: () => { tone(220, 0, 0.35, { type: 'sawtooth', gain: 0.12, slide: -90 }); tone(160, 0.2, 0.4, { type: 'square', gain: 0.08, slide: -60 }); },
  boom: () => { noise(0, 0.9, 0.35, 900); tone(140, 0, 0.8, { type: 'sine', gain: 0.3, slide: -100 }); },
  ding: () => { tone(1568, 0, 0.5, { type: 'sine', gain: 0.14 }); tone(2093, 0.02, 0.6, { type: 'sine', gain: 0.08 }); },
  menu: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.09, 0.22, { type: 'triangle', gain: 0.12 })),
  win: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.12, 0.3, { type: 'triangle', gain: 0.13 })),
  lose: () => [392, 330, 262, 196].forEach((f, i) => tone(f, i * 0.16, 0.32, { type: 'triangle', gain: 0.12 })),
  whoosh: () => noise(0, 0.25, 0.1, 1200),
};

export function play(name) {
  if (!enabled) return;
  try { SOUNDS[name]?.(); } catch { /* audio indisponible */ }
}

export function buzz(pattern) {
  if (!vibrateOn) return;
  try { navigator.vibrate?.(pattern); } catch { /* pas de vibreur */ }
}

/** À appeler sur un geste de l'utilisateur pour débloquer l'audio sur iOS. */
export function unlock() { if (enabled) ac(); }
