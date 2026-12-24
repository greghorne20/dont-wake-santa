/**
 * Pure calibration: filtered acceleration samples in, dead zone and gain scale out.
 * No DOM, no clock. Timestamps come in with the samples.
 */
import { config } from './config';
import { clamp } from './detector';

export interface Calibration {
  deadZone: number;
  gainScale: number;
}

type CalConfig = typeof config.calibration;

export const DEFAULT_CALIBRATION: Calibration = {
  deadZone: config.motion.deadZone,
  gainScale: config.motion.gainScale,
};

/** Nearest-rank percentile. Returns 0 for an empty list. */
export function percentile(values: readonly number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.ceil((p / 100) * sorted.length);
  return sorted[clamp(rank - 1, 0, sorted.length - 1)]!;
}

export function deadZoneFromStill(samples: readonly number[], c: CalConfig = config.calibration): number {
  const p = percentile(samples, c.deadZonePercentile);
  return clamp(c.deadZoneMult * p, c.deadZoneMin, c.deadZoneMax);
}

export type ShakeResult = { ok: true; gainScale: number; peak: number } | { ok: false; peak: number };

export function gainScaleFromShake(samples: readonly number[], c: CalConfig = config.calibration): ShakeResult {
  const peak = samples.reduce((m, v) => Math.max(m, v), 0);
  if (peak < c.minShakePeak) return { ok: false, peak };
  return { ok: true, peak, gainScale: clamp(c.targetPeak / peak, c.gainScaleMin, c.gainScaleMax) };
}

/** Validates a stored calibration. */
export function parseCalibration(v: unknown): Calibration | null {
  if (!v || typeof v !== 'object') return null;
  const { deadZone, gainScale } = v as Record<string, unknown>;
  if (typeof deadZone !== 'number' || typeof gainScale !== 'number') return null;
  if (!Number.isFinite(deadZone) || !Number.isFinite(gainScale)) return null;
  const c = config.calibration;
  return {
    deadZone: clamp(deadZone, c.deadZoneMin, c.deadZoneMax),
    gainScale: clamp(gainScale, c.gainScaleMin, c.gainScaleMax),
  };
}

export type CalibratorPhase = 'still' | 'shake' | 'retry' | 'done';

/**
 * Runs the two calibration phases from timestamped readings.
 * The still phase starts at the first reading; the shake phase follows immediately.
 * If the shake is too gentle the phase becomes 'retry' until retryShake() is called.
 */
export class Calibrator {
  phase: CalibratorPhase = 'still';
  deadZone = DEFAULT_CALIBRATION.deadZone;
  result: Calibration | null = null;
  lastPeak = 0;

  private phaseStart: number | null = null;
  private lastT = 0;
  private still: number[] = [];
  private shake: number[] = [];

  constructor(private readonly c: CalConfig = config.calibration) {}

  /** Progress through the current timed phase, 0..1. */
  get progress(): number {
    if (this.phaseStart === null) return 0;
    const len = this.phase === 'still' ? this.c.stillMs : this.c.shakeMs;
    return this.phase === 'still' || this.phase === 'shake'
      ? clamp((this.lastT - this.phaseStart) / len, 0, 1)
      : 1;
  }

  push(a: number, t: number): void {
    this.lastT = t;
    if (this.phase === 'retry' || this.phase === 'done') return;
    if (this.phaseStart === null) this.phaseStart = t;
    const elapsed = t - this.phaseStart;

    if (this.phase === 'still') {
      if (elapsed < this.c.stillMs) {
        this.still.push(a);
        return;
      }
      this.deadZone = deadZoneFromStill(this.still, this.c);
      this.phase = 'shake';
      this.phaseStart = t;
      this.shake = [a];
      return;
    }

    // shake
    if (elapsed < this.c.shakeMs) {
      this.shake.push(a);
      return;
    }
    const r = gainScaleFromShake(this.shake, this.c);
    this.lastPeak = r.peak;
    if (r.ok) {
      this.result = { deadZone: this.deadZone, gainScale: r.gainScale };
      this.phase = 'done';
    } else {
      this.phase = 'retry';
    }
  }

  retryShake(): void {
    if (this.phase !== 'retry') return;
    this.phase = 'shake';
    this.phaseStart = null;
    this.shake = [];
  }
}
