/** Wake lock, fullscreen, orientation, vibration. Every feature is optional. */

let wakeLock: WakeLockSentinel | null = null;
let wantWakeLock = false;

export async function requestWakeLock(): Promise<void> {
  wantWakeLock = true;
  if (!('wakeLock' in navigator) || document.visibilityState !== 'visible') return;
  if (wakeLock && !wakeLock.released) return;
  try {
    wakeLock = await navigator.wakeLock.request('screen');
  } catch {
    // Unsupported or refused: continue silently.
  }
}

document.addEventListener('visibilitychange', () => {
  if (wantWakeLock && document.visibilityState === 'visible') void requestWakeLock();
});

/** Android: fullscreen then portrait lock. Call synchronously inside a tap handler. */
export function enterFullscreenPortrait(): void {
  const el = document.documentElement;
  if (!el.requestFullscreen || document.fullscreenElement) return;
  try {
    el.requestFullscreen({ navigationUI: 'hide' })
      .then(() => {
        const o = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
        return o?.lock?.('portrait');
      })
      .catch(() => {});
  } catch {
    // ignore
  }
}

export function canVibrate(): boolean {
  return typeof navigator.vibrate === 'function';
}

export function vibrate(pattern: number | number[]): void {
  try {
    if (canVibrate()) navigator.vibrate(pattern);
  } catch {
    // ignore
  }
}

export function isIOS(): boolean {
  const ua = navigator.userAgent;
  return /iPhone|iPad|iPod/.test(ua) || (ua.includes('Mac') && navigator.maxTouchPoints > 1);
}

export function isLikelyDesktop(): boolean {
  return !window.matchMedia('(pointer: coarse)').matches;
}

/** Block pinch zoom, double-tap zoom and the long-press menu. */
export function suppressGestures(): void {
  const prevent = (e: Event) => e.preventDefault();
  document.addEventListener('gesturestart', prevent, { passive: false });
  document.addEventListener('contextmenu', (e) => {
    if (!(e.target as Element | null)?.closest?.('.allow-select')) e.preventDefault();
  });
  document.addEventListener(
    'touchmove',
    (e) => {
      if (e.touches.length > 1) e.preventDefault();
    },
    { passive: false },
  );
  let lastTouchEnd = 0;
  document.addEventListener(
    'touchend',
    (e) => {
      const now = e.timeStamp;
      if (now - lastTouchEnd < 300 && !(e.target as Element | null)?.closest?.('input,textarea')) e.preventDefault();
      lastTouchEnd = now;
    },
    { passive: false },
  );
}
