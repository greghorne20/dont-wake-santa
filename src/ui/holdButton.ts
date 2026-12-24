/** Press-and-hold button with a visible fill. Releasing early resets it. */
import { h } from './dom';

export interface HoldButton {
  el: HTMLButtonElement;
  setEnabled(enabled: boolean): void;
  readonly holding: boolean;
  destroy(): void;
}

export function createHoldButton(opts: {
  label: string;
  holdMs: number;
  onHoldChange?: (holding: boolean) => void;
  onComplete: () => void;
}): HoldButton {
  const fill = h('span', { class: 'hold-fill', 'aria-hidden': 'true' }, opts.label);
  const el = h('button', { class: 'hold-btn', type: 'button' }, fill, h('span', { class: 'hold-label' }, opts.label));
  el.setAttribute('aria-label', `${opts.label}: press and hold`);

  let enabled = true;
  let start: number | null = null;
  let raf = 0;

  const setFill = (p: number) => el.style.setProperty('--fill', String(p));

  const end = () => {
    if (start === null) return;
    start = null;
    cancelAnimationFrame(raf);
    setFill(0);
    opts.onHoldChange?.(false);
  };

  const tick = () => {
    if (start === null) return;
    const p = (performance.now() - start) / opts.holdMs;
    if (p >= 1) {
      setFill(1);
      start = null;
      opts.onHoldChange?.(false);
      opts.onComplete();
      return;
    }
    setFill(p);
    raf = requestAnimationFrame(tick);
  };

  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (!enabled || start !== null) return;
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    start = performance.now();
    opts.onHoldChange?.(true);
    raf = requestAnimationFrame(tick);
  });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) el.addEventListener(ev, end);
  // Keyboard fallback for accessibility: hold Space or Enter.
  el.addEventListener('keydown', (e) => {
    if ((e.key === ' ' || e.key === 'Enter') && !e.repeat && enabled && start === null) {
      e.preventDefault();
      start = performance.now();
      opts.onHoldChange?.(true);
      raf = requestAnimationFrame(tick);
    }
  });
  el.addEventListener('keyup', end);
  el.addEventListener('click', (e) => e.preventDefault());

  return {
    el,
    get holding() {
      return start !== null;
    },
    setEnabled(b: boolean) {
      enabled = b;
      el.disabled = !b;
      if (!b) end();
      if (b) setFill(0);
    },
    destroy() {
      end();
    },
  };
}
