/** devicemotion: permission, availability, and a running filter. */
import { MotionFilter, type MotionReading, type MotionSample, type Vec3 } from './detector';

export type MotionPermission = 'granted' | 'denied';

type PermissionFn = () => Promise<string>;

/** Must be called synchronously inside a user tap handler, before any await. */
export function requestMotionPermission(): Promise<MotionPermission> {
  const DME = (globalThis as { DeviceMotionEvent?: { requestPermission?: PermissionFn } }).DeviceMotionEvent;
  if (DME && typeof DME.requestPermission === 'function') {
    try {
      return DME.requestPermission().then(
        (r) => (r === 'granted' ? 'granted' : 'denied'),
        () => 'denied' as const,
      );
    } catch {
      return Promise.resolve('denied');
    }
  }
  return Promise.resolve('granted');
}

export function hasMotionApi(): boolean {
  return typeof window !== 'undefined' && 'DeviceMotionEvent' in window;
}

function copyVec(v: DeviceMotionEventAcceleration | null): Vec3 | null {
  return v ? { x: v.x, y: v.y, z: v.z } : null;
}

export type ReadingListener = (r: MotionReading, s: MotionSample) => void;

/** Runs from Start onward so the filter is settled before anyone presses Go. */
export class MotionSensor {
  readonly filter = new MotionFilter();
  last: MotionReading | null = null;
  lastSample: MotionSample | null = null;
  /** True once any usable reading has arrived. */
  everUsable = false;

  private listeners = new Set<ReadingListener>();
  private running = false;
  private forcedOff = false;
  private recentTimes: number[] = [];

  start(): void {
    if (this.running) return;
    this.running = true;
    window.addEventListener('devicemotion', this.onEvent);
  }

  stop(): void {
    this.running = false;
    window.removeEventListener('devicemotion', this.onEvent);
  }

  subscribe(fn: ReadingListener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** Events per second over the last second of events. */
  get eventRate(): number {
    const ts = this.recentTimes;
    if (ts.length < 2) return 0;
    return ((ts.length - 1) * 1000) / (ts[ts.length - 1]! - ts[0]!);
  }

  /** Debug: make the sensor look dead. */
  forceUnavailable(on = true): void {
    this.forcedOff = on;
  }

  /** Resolves true on the first usable reading, false after `timeoutMs` without one. */
  waitForUsable(timeoutMs: number): Promise<boolean> {
    if (this.everUsable && !this.forcedOff) return Promise.resolve(true);
    return new Promise((resolve) => {
      const timer = window.setTimeout(() => {
        unsub();
        resolve(false);
      }, timeoutMs);
      const unsub = this.subscribe((r) => {
        if (!r.usable) return;
        window.clearTimeout(timer);
        unsub();
        resolve(true);
      });
    });
  }

  private onEvent = (e: DeviceMotionEvent): void => {
    if (this.forcedOff) return;
    const s: MotionSample = {
      t: e.timeStamp,
      acc: copyVec(e.acceleration),
      accG: copyVec(e.accelerationIncludingGravity),
    };
    const r = this.filter.push(s);
    this.last = r;
    this.lastSample = s;
    if (r.usable) this.everUsable = true;

    const ts = this.recentTimes;
    ts.push(s.t);
    while (ts.length > 1 && s.t - ts[0]! > 1000) ts.shift();

    for (const fn of this.listeners) fn(r, s);
  };
}
