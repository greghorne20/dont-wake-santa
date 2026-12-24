import { describe, expect, it } from 'vitest';
import { Calibrator, deadZoneFromStill, gainScaleFromShake, parseCalibration, percentile } from './calibration';

const repeat = (v: number, n = 180) => Array.from({ length: n }, () => v);

describe('percentile', () => {
  it('uses nearest rank', () => {
    const v = Array.from({ length: 100 }, (_, i) => i + 1);
    expect(percentile(v, 95)).toBe(95);
    expect(percentile([], 95)).toBe(0);
    expect(percentile([3], 95)).toBe(3);
  });
});

describe('deadZoneFromStill', () => {
  it('silent input clamps to the minimum', () => {
    expect(deadZoneFromStill(repeat(0))).toBe(1.0);
    expect(deadZoneFromStill([])).toBe(1.0);
  });
  it('typical tremor scales by 1.5', () => {
    expect(deadZoneFromStill(repeat(1.2))).toBeCloseTo(1.8);
  });
  it('noisy input clamps to the maximum', () => {
    expect(deadZoneFromStill(repeat(5))).toBe(2.5);
  });
  it('ignores a few outliers above the 95th percentile', () => {
    const v = [...repeat(0.8, 97), 20, 20, 20];
    expect(deadZoneFromStill(v)).toBeCloseTo(1.2);
  });
});

describe('gainScaleFromShake', () => {
  it('a typical shake lands near 1', () => {
    expect(gainScaleFromShake([1, 3, 5, 4])).toEqual({ ok: true, peak: 5, gainScale: 1 });
  });
  it('a violent shake clamps to the minimum', () => {
    expect(gainScaleFromShake([30, 10])).toMatchObject({ ok: true, gainScale: 0.6 });
  });
  it('a soft shake clamps to the maximum', () => {
    expect(gainScaleFromShake([2.5])).toMatchObject({ ok: true, gainScale: 1.6 });
    expect(gainScaleFromShake([4])).toMatchObject({ ok: true, gainScale: 1.25 });
  });
  it('asks to try again under 2', () => {
    expect(gainScaleFromShake([0.5, 1.9])).toEqual({ ok: false, peak: 1.9 });
    expect(gainScaleFromShake([])).toEqual({ ok: false, peak: 0 });
  });
});

describe('parseCalibration', () => {
  it('accepts and clamps valid data', () => {
    expect(parseCalibration({ deadZone: 1.5, gainScale: 1.1 })).toEqual({ deadZone: 1.5, gainScale: 1.1 });
    expect(parseCalibration({ deadZone: 9, gainScale: 0 })).toEqual({ deadZone: 2.5, gainScale: 0.6 });
  });
  it('rejects garbage', () => {
    for (const v of [null, 'x', {}, { deadZone: 'a', gainScale: 1 }, { deadZone: NaN, gainScale: 1 }]) {
      expect(parseCalibration(v)).toBeNull();
    }
  });
});

describe('Calibrator', () => {
  function feed(c: Calibrator, from: number, to: number, a: (t: number) => number, hz = 60) {
    for (let t = from; t <= to; t += 1000 / hz) c.push(a(t), t);
  }

  it('runs still then shake and produces a result', () => {
    const c = new Calibrator();
    feed(c, 10_000, 12_990, () => 0.8);
    expect(c.phase).toBe('still');
    expect(c.progress).toBeGreaterThan(0.95);
    feed(c, 13_000, 13_100, () => 0.8);
    expect(c.phase).toBe('shake');
    expect(c.deadZone).toBeCloseTo(1.2);
    feed(c, 13_100, 15_200, (t) => (t > 14_000 && t < 14_100 ? 6.25 : 0.5));
    expect(c.phase).toBe('done');
    expect(c.result).toEqual({ deadZone: expect.closeTo(1.2), gainScale: 0.8 });
  });

  it('asks to retry a too-gentle shake, then succeeds', () => {
    const c = new Calibrator();
    feed(c, 0, 3100, () => 0.2);
    feed(c, 3100, 5200, () => 1.0);
    expect(c.phase).toBe('retry');
    expect(c.lastPeak).toBe(1.0);
    c.push(50, 5300); // ignored while waiting for retry
    c.retryShake();
    expect(c.phase).toBe('shake');
    feed(c, 6000, 8100, (t) => (t > 7000 && t < 7050 ? 2.5 : 0.3));
    expect(c.phase).toBe('done');
    expect(c.result).toEqual({ deadZone: 1.0, gainScale: 1.6 });
  });
});
