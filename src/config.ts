/**
 * Every tunable value in the game. All numbers are untested starting guesses:
 * tune them on real phones with the ?debug screen.
 */
export const config = {
  motion: {
    /** Cap on acceleration magnitude, m/s^2. */
    maxAccel: 30,
    /** Cap on seconds between events. */
    maxDt: 0.1,
    /** Acceleration below this is free, m/s^2. Replaced by calibration. */
    deadZone: 1.2,
    /**
     * Meter points per (m/s^2 above dead zone) per second. Tuned from a real Android
     * recording (src/fixtures/android-handling.ts): hand movement peaks around 3-5 m/s^2.
     */
    gain: 70,
    /** Per-phone gain multiplier. Replaced by calibration. */
    gainScale: 1.0,
    /** Meter points drained per second. */
    drain: 8,
    /** Time constant of the low-pass gravity estimate used when event.acceleration is null, s. */
    gravityTauS: 0.5,
    /** Fallback readings are ignored for this long after the first sample, ms. */
    gravityWarmupMs: 500,
    /** Motion counts at this strength while "Got him" is held. */
    gotHimMotionFactor: 0.5,
  },

  calibration: {
    stillMs: 3000,
    shakeMs: 2000,
    /** deadZone = clamp(deadZoneMult * p95, deadZoneMin, deadZoneMax) */
    deadZoneMult: 1.5,
    deadZonePercentile: 95,
    deadZoneMin: 1.0,
    deadZoneMax: 2.5,
    /** gainScale = clamp(targetPeak / peak, gainScaleMin, gainScaleMax) */
    targetPeak: 5,
    gainScaleMin: 0.6,
    gainScaleMax: 1.6,
    /** A shake peak under this asks the player to try again, m/s^2. */
    minShakePeak: 2,
  },

  sensor: {
    /** No usable reading within this long means the phone isn't sending motion, ms. */
    firstReadingTimeoutMs: 1000,
  },

  game: {
    minPlayers: 2,
    maxPlayers: 12,
    /** Each new lap multiplies sensitivity by this. */
    lapSensitivity: 1.15,
    /** After Go, motion is ignored for this long, ms. */
    graceMs: 500,
    /** Pass timer, ms, starting after the grace period. */
    passMs: 20_000,
    /** "Got him" must be held this long, ms. */
    gotHimHoldMs: 500,
    /** "Got him" is disabled for this long after Go, ms. */
    gotHimDisabledMs: 1500,
    /** The caught screen advances on its own after this long, ms. */
    caughtAutoAdvanceMs: 3000,
  },

  santa: {
    /** Meter values where Santa reaches stages 1..4. */
    stageThresholds: [25, 50, 75, 100],
    /** Points the meter must fall below a threshold before Santa drops back a stage. */
    hysteresis: 5,
  },

  storageKeys: {
    calibration: 'dws.calibration.v2',
    players: 'dws.players.v1',
    muted: 'dws.muted.v1',
  },
} as const;
