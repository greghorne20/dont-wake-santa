/**
 * All sound is generated with Web Audio. Everything goes through a master gain
 * and a hard limiter so the roar is startling but never painfully loud.
 */
import { config } from './config';
import type { SantaStage } from './detector';
import { loadJSON, saveJSON } from './storage';

const MASTER_LEVEL = 0.8;

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noise: AudioBuffer | null = null;
let muted = loadJSON(config.storageKeys.muted, (v) => (typeof v === 'boolean' ? v : null)) ?? false;

/** Must be called synchronously inside a user tap handler. */
export function unlockAudio(): void {
  try {
    if (!ctx) {
      const AC =
        window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      ctx = new AC();
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -14;
      limiter.knee.value = 4;
      limiter.ratio.value = 20;
      limiter.attack.value = 0.002;
      limiter.release.value = 0.2;
      master = ctx.createGain();
      master.gain.value = muted ? 0 : MASTER_LEVEL;
      master.connect(limiter).connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    void ctx.resume();
  } catch {
    ctx = null;
  }
}

export function isMuted(): boolean {
  return muted;
}

export function setMuted(m: boolean): void {
  muted = m;
  saveJSON(config.storageKeys.muted, m);
  if (master && ctx) master.gain.setTargetAtTime(m ? 0 : MASTER_LEVEL, ctx.currentTime, 0.02);
}

document.addEventListener('visibilitychange', () => {
  if (!ctx) return;
  if (document.visibilityState === 'visible') void ctx.resume();
  else setSnoreStage(null);
});

// ---------- building blocks ----------

function ready(): { c: AudioContext; out: GainNode } | null {
  return ctx && master && ctx.state !== 'closed' ? { c: ctx, out: master } : null;
}

/** Gain envelope: 0 -> peak at `attack` -> 0 at `dur`. */
function env(c: AudioContext, t: number, peak: number, attack: number, dur: number): GainNode {
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  return g;
}

function noiseSource(c: AudioContext, t: number, dur: number): AudioBufferSourceNode {
  const src = c.createBufferSource();
  src.buffer = noise;
  src.loop = true;
  src.start(t, Math.random());
  src.stop(t + dur + 0.05);
  return src;
}

function filter(c: AudioContext, type: BiquadFilterType, freq: number, q = 1): BiquadFilterNode {
  const f = c.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  return f;
}

// ---------- snoring ----------

/** One snore: a fluttering inhale, then a soft "pfff" exhale. */
function snoreBreath(intensity: number, length: number): void {
  const a = ready();
  if (!a) return;
  const { c, out } = a;
  const t = c.currentTime + 0.02;

  // Rumbling inhale: a low buzz with a flutter, plus breathy noise.
  const buzz = c.createOscillator();
  buzz.type = 'sawtooth';
  buzz.frequency.setValueAtTime(62 + Math.random() * 10, t);
  buzz.frequency.linearRampToValueAtTime(78, t + length);
  const flutter = c.createGain();
  flutter.gain.value = 0.5;
  const lfo = c.createOscillator();
  lfo.frequency.value = 18 + Math.random() * 8;
  const lfoDepth = c.createGain();
  lfoDepth.gain.value = 0.5;
  lfo.connect(lfoDepth).connect(flutter.gain);
  buzz
    .connect(filter(c, 'lowpass', 380, 2))
    .connect(flutter)
    .connect(env(c, t, 0.22 * intensity, length * 0.7, length))
    .connect(out);
  buzz.start(t);
  lfo.start(t);
  buzz.stop(t + length + 0.05);
  lfo.stop(t + length + 0.05);

  const bp = filter(c, 'bandpass', 380, 0.9);
  bp.frequency.linearRampToValueAtTime(620, t + length);
  noiseSource(c, t, length).connect(bp).connect(env(c, t, 0.12 * intensity, length * 0.7, length)).connect(out);

  // Exhale.
  const te = t + length + 0.25;
  const exLen = length * 0.7;
  noiseSource(c, te, exLen)
    .connect(filter(c, 'lowpass', 900, 0.7))
    .connect(env(c, te, 0.06 * intensity, exLen * 0.3, exLen))
    .connect(out);
}

/** A short, piggy snort. */
export function snort(): void {
  const a = ready();
  if (!a) return;
  const { c, out } = a;
  const t = c.currentTime + 0.01;
  const o = c.createOscillator();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(140, t);
  o.frequency.exponentialRampToValueAtTime(70, t + 0.22);
  o.connect(filter(c, 'bandpass', 520, 3)).connect(env(c, t, 0.5, 0.02, 0.25)).connect(out);
  o.start(t);
  o.stop(t + 0.3);
  noiseSource(c, t, 0.2).connect(filter(c, 'bandpass', 900, 1.5)).connect(env(c, t, 0.2, 0.01, 0.18)).connect(out);
}

let snoreStage: SantaStage | null = null;
let snoreTimer = 0;

const rand = (lo: number, hi: number) => lo + Math.random() * (hi - lo);

function snoreLoop(): void {
  window.clearTimeout(snoreTimer);
  let next = 500;
  switch (snoreStage) {
    case null:
    case 4:
      return;
    case 0:
      snoreBreath(0.8, 1.6);
      next = 4200;
      break;
    case 1:
      snoreBreath(rand(0.5, 1.1), rand(0.9, 1.8));
      next = rand(2200, 4500);
      break;
    case 2:
      if (Math.random() < 0.6) snort();
      else snoreBreath(rand(0.6, 1), rand(0.6, 1.2));
      next = rand(1500, 2800);
      break;
    case 3:
      // Santa holds his breath: the snoring stops.
      next = 400;
      break;
  }
  snoreTimer = window.setTimeout(snoreLoop, next);
}

/** Drives the snoring from Santa's stage. null stops it. */
export function setSnoreStage(stage: SantaStage | null): void {
  const prev = snoreStage;
  snoreStage = stage;
  if (stage === null || stage === 4) {
    window.clearTimeout(snoreTimer);
    return;
  }
  if (prev === null || prev === 4) {
    snoreTimer = window.setTimeout(snoreLoop, 300);
  } else if (stage === 2 && prev < 2) {
    snort();
    window.clearTimeout(snoreTimer);
    snoreTimer = window.setTimeout(snoreLoop, 1400);
  }
}

// ---------- roar ----------

/** A sung vowel: sawtooth through two formant filters, with vibrato. */
function vowel(c: AudioContext, out: AudioNode, t: number, dur: number, f0: number, f1: number, formants: [number, number], peak: number) {
  const o = c.createOscillator();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const vib = c.createOscillator();
  vib.frequency.value = 7;
  const vibDepth = c.createGain();
  vibDepth.gain.value = f0 * 0.04;
  vib.connect(vibDepth).connect(o.frequency);
  const e = env(c, t, peak, 0.04, dur);
  for (const [f, q] of [
    [formants[0], 5],
    [formants[1], 7],
  ] as const) {
    o.connect(filter(c, 'bandpass', f, q)).connect(e);
  }
  // A little growl underneath.
  const growl = c.createOscillator();
  growl.type = 'square';
  growl.frequency.setValueAtTime(f0 / 2, t);
  growl.frequency.exponentialRampToValueAtTime(f1 / 2, t + dur);
  growl.connect(filter(c, 'lowpass', 300)).connect(env(c, t, peak * 0.25, 0.04, dur)).connect(out);
  e.connect(out);
  for (const n of [o, vib, growl]) {
    n.start(t);
    n.stop(t + dur + 0.05);
  }
}

/** "HO HO WHO?!": a startled snort-gasp, then a booming, puzzled Santa. */
export function roar(): void {
  setSnoreStage(null);
  const a = ready();
  if (!a) return;
  const { c, out } = a;
  const t = c.currentTime + 0.02;

  // Startle: a rising gasp.
  const bp = filter(c, 'bandpass', 700, 1.2);
  bp.frequency.exponentialRampToValueAtTime(2200, t + 0.22);
  noiseSource(c, t, 0.25).connect(bp).connect(env(c, t, 0.35, 0.18, 0.25)).connect(out);

  const o: [number, number] = [520, 900];
  const oo: [number, number] = [340, 760];
  vowel(c, out, t + 0.3, 0.3, 190, 165, o, 0.9);
  vowel(c, out, t + 0.68, 0.3, 190, 165, o, 0.9);
  vowel(c, out, t + 1.08, 0.6, 160, 340, oo, 1.0);
}

// ---------- small cues ----------

function bell(freq: number, delay: number, peak = 0.25): void {
  const a = ready();
  if (!a) return;
  const { c, out } = a;
  const t = c.currentTime + delay;
  for (const [mult, p] of [
    [1, 1],
    [2.76, 0.3],
  ] as const) {
    const o = c.createOscillator();
    o.frequency.value = freq * mult;
    o.connect(env(c, t, peak * p, 0.005, 1.2)).connect(out);
    o.start(t);
    o.stop(t + 1.3);
  }
}

/** Santa slept through it. */
export function chime(): void {
  bell(1047, 0);
  bell(1319, 0.12);
  bell(1568, 0.24);
}

/** A soft pop for Go. */
export function pop(): void {
  const a = ready();
  if (!a) return;
  const { c, out } = a;
  const t = c.currentTime + 0.01;
  const o = c.createOscillator();
  o.frequency.setValueAtTime(600, t);
  o.frequency.exponentialRampToValueAtTime(220, t + 0.08);
  o.connect(env(c, t, 0.25, 0.005, 0.1)).connect(out);
  o.start(t);
  o.stop(t + 0.15);
}

/** A cheerful fanfare for the winner. */
export function fanfare(): void {
  [523, 659, 784, 1047].forEach((f, i) => bell(f, i * 0.14, 0.22));
}
