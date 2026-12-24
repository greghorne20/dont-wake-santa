/** Live tuning values: config defaults, overwritten by calibration and the debug sliders. */
import type { Calibration } from './calibration';
import { config } from './config';
import type { MeterParams } from './detector';

export const tuning = {
  deadZone: config.motion.deadZone as number,
  gainScale: config.motion.gainScale as number,
  gain: config.motion.gain as number,
  drain: config.motion.drain as number,
  /** Debug override for the lap multiplier; null means use the real lap. */
  lapMultiplierOverride: null as number | null,
};

export function applyCalibration(c: Calibration): void {
  tuning.deadZone = c.deadZone;
  tuning.gainScale = c.gainScale;
}

export function meterParams(lapMult: number, holdingGotHim: boolean): MeterParams {
  return {
    deadZone: tuning.deadZone,
    gain: tuning.gain,
    gainScale: tuning.gainScale,
    drain: tuning.drain,
    lapMultiplier: tuning.lapMultiplierOverride ?? lapMult,
    motionFactor: holdingGotHim ? config.motion.gotHimMotionFactor : 1,
  };
}
