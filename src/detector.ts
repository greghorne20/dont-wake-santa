/**
 * Pure motion detection: samples in, meter out.
 * No DOM, no clock. Timestamps come in with the samples.
 */
import { config } from './config';

export interface Vec3 {
  x: number | null;
  y: number | null;
  z: number | null;
}

/** One devicemotion event, copied into plain data. `t` is event.timeStamp in ms. */
export interface MotionSample {
  t: number;
  acc: Vec3 | null;
  accG: Vec3 | null;
}

/** linear = event.acceleration; gravity = accelerationIncludingGravity minus a low-pass estimate. */
export type MotionSource = 'linear' | 'gravity' | 'none';

export interface MotionReading {
  /** Filtered, capped acceleration magnitude in m/s^2. This is what drives the meter. */
  a: number;
  /** Unfiltered magnitude of the source vector (includes gravity in fallback mode). */
  raw: number;
  /** Seconds since the previous sample, clamped. */
  dt: number;
  source: MotionSource;
  /** False while there is no data, or while the gravity fallback is warming up. */
  usable: boolean;
  t: number;
}

export interface FilterOptions {
  maxAccel: number;
  maxDt: number;
  gravityTauS: number;
  gravityWarmupMs: number;
}

export interface MeterParams {
  deadZone: number;
  gain: number;
  gainScale: number;
  drain: number;
  lapMultiplier: number;
  /** 1 normally, config.motion.gotHimMotionFactor while "Got him" is held. */
  motionFactor: number;
}

type Triple = [number, number, number];

export const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

function toTriple(v: Vec3 | null): Triple | null {
  if (!v) return null;
  const { x, y, z } = v;
  if (typeof x !== 'number' || typeof y !== 'number' || typeof z !== 'number') return null;
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return null;
  return [x, y, z];
}

const magnitude = (v: Triple): number => Math.hypot(v[0], v[1], v[2]);

/** Turns raw samples into a filtered acceleration magnitude. */
export class MotionFilter {
  private lastT: number | null = null;
  private gravity: Triple | null = null;
  private gravityStartT = 0;

  constructor(private readonly opts: FilterOptions = config.motion) {}

  reset(): void {
    this.lastT = null;
    this.gravity = null;
    this.gravityStartT = 0;
  }

  push(s: MotionSample): MotionReading {
    const { maxAccel, maxDt, gravityTauS, gravityWarmupMs } = this.opts;
    const dt = this.lastT === null ? 0 : clamp((s.t - this.lastT) / 1000, 0, maxDt);
    this.lastT = s.t;

    // Keep the gravity estimate running whenever we can, so the fallback is settled if we ever need it.
    const g = toTriple(s.accG);
    let linearFromGravity: Triple | null = null;
    let gravityReady = false;
    if (g) {
      if (!this.gravity) {
        this.gravity = [...g];
        this.gravityStartT = s.t;
      } else {
        const k = dt / (gravityTauS + dt);
        for (let i = 0; i < 3; i++) this.gravity[i]! += k * (g[i]! - this.gravity[i]!);
      }
      gravityReady = s.t - this.gravityStartT >= gravityWarmupMs;
      linearFromGravity = [g[0] - this.gravity[0], g[1] - this.gravity[1], g[2] - this.gravity[2]];
    }

    const lin = toTriple(s.acc);
    if (lin) {
      const raw = magnitude(lin);
      return { a: Math.min(raw, maxAccel), raw, dt, source: 'linear', usable: true, t: s.t };
    }
    if (g && linearFromGravity) {
      const a = gravityReady ? Math.min(magnitude(linearFromGravity), maxAccel) : 0;
      return { a, raw: magnitude(g), dt, source: 'gravity', usable: gravityReady, t: s.t };
    }
    return { a: 0, raw: 0, dt, source: 'none', usable: false, t: s.t };
  }
}

/** Advances the meter by one reading. */
export function stepMeter(meter: number, a: number, dt: number, p: MeterParams): number {
  const fill =
    Math.max(0, a - p.deadZone) * p.gain * p.gainScale * p.lapMultiplier * p.motionFactor * dt;
  return clamp(meter + fill - p.drain * dt, 0, 100);
}

/** Sensitivity multiplier for a 1-based lap number. */
export function lapMultiplier(lap: number, perLap: number = config.game.lapSensitivity): number {
  return Math.pow(perLap, Math.max(0, lap - 1));
}

export type SantaStage = 0 | 1 | 2 | 3 | 4;

/**
 * Santa's face stage for a meter value. Rising is immediate; falling back a stage
 * needs the meter `hysteresis` points below that stage's threshold.
 */
export function santaStage(
  meter: number,
  prev: SantaStage,
  thresholds: readonly number[] = config.santa.stageThresholds,
  hysteresis: number = config.santa.hysteresis,
): SantaStage {
  let raw = 0;
  for (let i = 0; i < thresholds.length; i++) if (meter >= thresholds[i]!) raw = i + 1;
  if (raw >= prev) return raw as SantaStage;
  let stage: number = prev;
  while (stage > raw && meter < thresholds[stage - 1]! - hysteresis) stage--;
  return stage as SantaStage;
}
