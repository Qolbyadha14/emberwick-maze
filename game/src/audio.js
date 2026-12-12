// Synthesised sound: no audio files, every cue is a small WebAudio voice —
// footsteps, a key's chime, a gate's grind, the Sun Gate chord. M mutes.

let ctx = null;
let muted = false;

export function ensureAudio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) ctx = new AC();
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

export function toggleMute() {
  muted = !muted;
  return muted;
}

export const isMuted = () => muted;

function tone(freq, dur, { type = 'sine', gain = 0.12, slide = 0, delay = 0 } = {}) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise(dur, { gain = 0.08, freq = 800, delay = 0 } = {}) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = freq;
  const amp = ctx.createGain();
  amp.gain.value = gain;
  src.connect(filter).connect(amp).connect(ctx.destination);
  src.start(t0);
}

export function playCue(type) {
  if (!ctx || muted) return;
  switch (type) {
    case 'step': noise(0.05, { gain: 0.025, freq: 500 }); break;
    case 'bump': tone(90, 0.09, { type: 'triangle', gain: 0.10, slide: -30 }); break;
    case 'locked': tone(140, 0.12, { type: 'square', gain: 0.05 }); tone(112, 0.16, { type: 'square', gain: 0.05, delay: 0.1 }); break;
    case 'key': tone(1320, 0.14, { gain: 0.10 }); tone(1980, 0.22, { gain: 0.08, delay: 0.09 }); break;
    case 'gate': noise(0.55, { gain: 0.12, freq: 320 }); tone(65, 0.55, { type: 'sawtooth', gain: 0.05, slide: 25 }); break;
    case 'relic': [880, 1174, 1568].forEach((f, i) => tone(f, 0.2, { gain: 0.08, delay: i * 0.08 })); break;
    case 'flask': tone(520, 0.16, { gain: 0.09, slide: 260 }); break;
    case 'thorn': noise(0.14, { gain: 0.10, freq: 2400 }); tone(300, 0.14, { type: 'triangle', gain: 0.08, slide: -140 }); break;
    case 'wardenHit': tone(180, 0.4, { type: 'sawtooth', gain: 0.12, slide: -110 }); noise(0.3, { gain: 0.1, freq: 900 }); break;
    case 'chalk': noise(0.08, { gain: 0.05, freq: 3000 }); break;
    case 'waypoint': tone(740, 0.09, { gain: 0.06 }); break;
    case 'dark': tone(220, 0.9, { type: 'triangle', gain: 0.11, slide: -160 }); break;
    case 'clear': [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.42, { gain: 0.10, delay: i * 0.13 })); break;
    default: break;
  }
}
