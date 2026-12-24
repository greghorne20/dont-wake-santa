import { describe, expect, it } from 'vitest';
import { config } from './config';
import { MotionFilter, type MeterParams, type MotionSample, lapMultiplier, santaStage, stepMeter } from './detector';
import { ANDROID_HANDLING } from './fixtures/android-handling';

const params: MeterParams = {
  deadZone: config.motion.deadZone,
  gain: config.motion.gain,
  gainScale: 1,
  drain: config.motion.drain,
  lapMultiplier: 1,
  motionFactor: 1,
};

/** Deterministic PRNG so noise is repeatable. */
function mulberry32(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Signal = (tSec: number) => [number, number, number];

/** Hand tremor: up to ±0.3 m/s^2 per axis. */
function stillNoise(seed = 1): Signal {
  const r = mulberry32(seed);
  return () => [(r() - 0.5) * 0.6, (r() - 0.5) * 0.6, (r() - 0.5) * 0.6];
}

/**
 * Half-sine pulse along x of `peak` m/s^2 lasting `ms`, starting at `startSec`, on top of `base`.
 * Real phones show hard hand jolts of roughly 5-6 m/s^2 (see fixtures/android-handling.ts).
 */
function jolt(base: Signal, startSec: number, peak = 6, ms = 200): Signal {
  return (t) => {
    const v = base(t);
    const u = (t - startSec) / (ms / 1000);
    if (u > 0 && u < 1) v[0] += peak * Math.sin(Math.PI * u);
    return v;
  };
}

function wobble(amplitude: number, hz: number): Signal {
  return (t) => [amplitude * Math.sin(2 * Math.PI * hz * t), 0, 0];
}

interface RunResult {
  final: number;
  peak: number;
  sources: Set<string>;
  timeToFull: number | null;
}

function run(
  signal: Signal,
  rateHz: number,
  seconds: number,
  opts: { fallback?: boolean; start?: number; p?: MeterParams } = {},
): RunResult {
  const f = new MotionFilter();
  let meter = opts.start ?? 0;
  let peak = meter;
  let timeToFull: number | null = null;
  const sources = new Set<string>();
  const n = Math.round(seconds * rateHz);
  for (let i = 0; i <= n; i++) {
    const tSec = i / rateHz;
    const [x, y, z] = signal(tSec);
    const s: MotionSample = opts.fallback
      ? { t: tSec * 1000, acc: { x: null, y: null, z: null }, accG: { x, y, z: z + 9.81 } }
      : { t: tSec * 1000, acc: { x, y, z }, accG: { x, y, z: z + 9.81 } };
    const r = f.push(s);
    sources.add(r.source);
    meter = stepMeter(meter, r.a, r.dt, opts.p ?? params);
    peak = Math.max(peak, meter);
    if (meter >= 100 && timeToFull === null) timeToFull = tSec;
  }
  return { final: meter, peak, sources, timeToFull };
}

describe('detector', () => {
  it('stillness stays at 0', () => {
    for (const hz of [30, 60, 100]) {
      const r = run(stillNoise(hz), hz, 20);
      expect(r.peak).toBe(0);
    }
  });

  it('a hard jolt takes 30 to 60 points', () => {
    const r = run(jolt(stillNoise(), 1), 60, 3);
    expect(r.peak).toBeGreaterThanOrEqual(30);
    expect(r.peak).toBeLessThanOrEqual(60);
  });

  it('two hard jolts do not quite wake him, three do', () => {
    const two = run(jolt(jolt(stillNoise(), 1), 1.5), 60, 3);
    expect(two.peak).toBeLessThan(100);
    const three = run(jolt(jolt(jolt(stillNoise(), 1), 1.5), 2), 60, 3);
    expect(three.timeToFull).not.toBeNull();
  });

  it('sustained wobble eventually wakes him', () => {
    const r = run(wobble(4, 2), 60, 15);
    expect(r.timeToFull).not.toBeNull();
    expect(r.timeToFull!).toBeLessThan(10);
  });

  it('careful movement is nearly free', () => {
    const r = run(wobble(1.5, 1), 60, 20);
    expect(r.peak).toBeLessThan(5);
  });

  it('the meter drains', () => {
    const r = run(stillNoise(), 60, 2, { start: 50 });
    expect(r.final).toBeCloseTo(50 - config.motion.drain * 2, 0);
    expect(run(stillNoise(), 60, 10, { start: 50 }).final).toBe(0);
  });

  it('results are close at 30, 60 and 100 Hz', () => {
    const joltPeaks = [30, 60, 100].map((hz) => run(jolt(stillNoise(), 1), hz, 3).peak);
    const wobbleFinals = [30, 60, 100].map((hz) => run(wobble(3, 1.5), hz, 3).final);
    for (const set of [joltPeaks, wobbleFinals]) {
      const mean = set.reduce((a, b) => a + b, 0) / set.length;
      for (const v of set) expect(Math.abs(v - mean) / mean).toBeLessThan(0.1);
    }
  });

  it('null acceleration uses the gravity fallback', () => {
    const still = run(stillNoise(), 60, 5, { fallback: true });
    expect(still.sources).toEqual(new Set(['gravity']));
    expect(still.peak).toBe(0);
    const j = run(jolt(stillNoise(), 1.5), 60, 3, { fallback: true });
    expect(j.peak).toBeGreaterThanOrEqual(25);
    expect(j.peak).toBeLessThanOrEqual(60);
  });

  it('missing acceleration entirely is treated as gravity fallback', () => {
    const f = new MotionFilter();
    const r = f.push({ t: 0, acc: null, accG: { x: 0, y: 0, z: 9.8 } });
    expect(r.source).toBe('gravity');
  });

  it('ignores the first 500 ms of fallback readings', () => {
    const f = new MotionFilter();
    const g = { x: 0, y: 0, z: 9.8 };
    expect(f.push({ t: 0, acc: null, accG: g }).usable).toBe(false);
    expect(f.push({ t: 250, acc: null, accG: { x: 15, y: 0, z: 9.8 } })).toMatchObject({ usable: false, a: 0 });
    expect(f.push({ t: 600, acc: null, accG: g }).usable).toBe(true);
  });

  it('reports no source when both vectors are null', () => {
    const f = new MotionFilter();
    expect(f.push({ t: 0, acc: null, accG: null })).toMatchObject({ source: 'none', usable: false });
  });

  it('clamps dt and acceleration', () => {
    const f = new MotionFilter();
    f.push({ t: 0, acc: { x: 0, y: 0, z: 0 }, accG: null });
    const r = f.push({ t: 5000, acc: { x: 100, y: 0, z: 0 }, accG: null });
    expect(r.dt).toBe(0.1);
    expect(r.a).toBe(30);
    expect(r.raw).toBe(100);
    const back = f.push({ t: 4000, acc: { x: 0, y: 0, z: 0 }, accG: null });
    expect(back.dt).toBe(0);
  });

  it('half strength while Got him is held', () => {
    const full = run(jolt(stillNoise(), 1), 60, 3).peak;
    const half = run(jolt(stillNoise(), 1), 60, 3, { p: { ...params, motionFactor: 0.5 } }).peak;
    expect(half).toBeLessThan(full * 0.6);
  });
});

describe('real Android recording', () => {
  function replay(untilMs = Infinity) {
    const f = new MotionFilter();
    let meter = 0;
    let peak = 0;
    for (const [t, x, y, z] of ANDROID_HANDLING) {
      if (t >= untilMs) break;
      const r = f.push({ t, acc: { x, y, z }, accG: null });
      meter = stepMeter(meter, r.a, r.dt, params);
      peak = Math.max(peak, meter);
    }
    return peak;
  }

  it('holding still stays at 0', () => {
    expect(replay(1800)).toBe(0);
  });

  it('moderate jiggling stirs him without waking him', () => {
    const p = replay(4200);
    expect(p).toBeGreaterThan(20);
    expect(p).toBeLessThan(60);
  });

  it('the vigorous handling wakes him', () => {
    expect(replay()).toBe(100);
  });
});

describe('lapMultiplier', () => {
  it('compounds 1.15 per lap', () => {
    expect(lapMultiplier(1)).toBe(1);
    expect(lapMultiplier(2)).toBeCloseTo(1.15);
    expect(lapMultiplier(3)).toBeCloseTo(1.3225);
  });
});

describe('santaStage', () => {
  it('rises immediately', () => {
    expect(santaStage(0, 0)).toBe(0);
    expect(santaStage(25, 0)).toBe(1);
    expect(santaStage(80, 1)).toBe(3);
    expect(santaStage(100, 3)).toBe(4);
  });

  it('applies 5 points of hysteresis when falling', () => {
    expect(santaStage(24, 1)).toBe(1);
    expect(santaStage(20.5, 1)).toBe(1);
    expect(santaStage(19.9, 1)).toBe(0);
    expect(santaStage(46, 3)).toBe(2);
    expect(santaStage(10, 3)).toBe(0);
  });
});
