/** The pass itself: Santa, receiver's name, timer, meter and the "Got him" button. */
import { setSnoreStage } from '../audio';
import { config } from '../config';
import { type SantaStage, santaStage, stepMeter } from '../detector';
import type { MotionSensor } from '../sensor';
import { meterParams } from '../tuning';
import { announce, h, type Screen } from './dom';
import { createHoldButton } from './holdButton';
import { createSanta } from './santa';

const STAGE_ANNOUNCE = ['', 'Santa stirs', 'Santa mumbles', 'One eye opens!', ''];

export function passingScreen(opts: {
  sensor: MotionSensor;
  receiver: string;
  lapMultiplier: number;
  onCaught: () => void;
  onWoke: (reason: 'meter' | 'timeout') => void;
  onCancel: () => void;
  onStage?: (stage: SantaStage) => void;
}): Screen {
  return (root) => {
    const g = config.game;
    const goAt = performance.now();
    let meter = 0;
    let stage: SantaStage = 0;
    let live = true;

    const santa = createSanta();
    const meterFill = h('div', { class: 'meter-fill' });
    const meterBar = h(
      'div',
      { class: 'meter', role: 'meter', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-label': 'How awake Santa is' },
      meterFill,
    );
    const timer = h('p', { class: 'timer', 'aria-hidden': 'true' });
    const gotHim = createHoldButton({
      label: 'Got him',
      holdMs: g.gotHimHoldMs,
      onComplete: () => end(() => opts.onCaught()),
    });
    gotHim.setEnabled(false);

    root.append(
      h(
        'section',
        { class: 'screen passing' },
        h('p', { class: 'lede passing-to' }, 'Passing to ', h('strong', {}, opts.receiver)),
        santa.el,
        meterBar,
        timer,
        h('div', { class: 'bottom' }, gotHim.el, h('p', { class: 'small' }, `${opts.receiver}: hold to catch`)),
      ),
    );
    announce(`Passing to ${opts.receiver}`);
    setSnoreStage(0);

    const end = (fn: () => void) => {
      if (!live) return;
      live = false;
      cleanup();
      fn();
    };

    const unsub = opts.sensor.subscribe((r) => {
      if (!live || performance.now() - goAt < g.graceMs) return;
      meter = stepMeter(meter, r.a, r.dt, meterParams(opts.lapMultiplier, gotHim.holding));
      if (meter >= 100) end(() => opts.onWoke('meter'));
    });

    let raf = 0;
    const frame = () => {
      if (!live) return;
      const elapsed = performance.now() - goAt;
      if (elapsed >= g.gotHimDisabledMs && gotHim.el.disabled) gotHim.setEnabled(true);
      const left = g.passMs - Math.max(0, elapsed - g.graceMs);
      timer.textContent = `${Math.max(0, Math.ceil(left / 1000))}`;
      timer.classList.toggle('low', left < 5000);
      if (left <= 0) return end(() => opts.onWoke('timeout'));

      const next = santaStage(meter, stage);
      if (next !== stage) {
        stage = next;
        santa.setStage(stage);
        setSnoreStage(stage);
        opts.onStage?.(stage);
        if (STAGE_ANNOUNCE[stage]) announce(STAGE_ANNOUNCE[stage]!);
      }
      meterFill.style.transform = `scaleX(${meter / 100})`;
      meterBar.setAttribute('aria-valuenow', meter.toFixed(0));
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') end(() => opts.onCancel());
    };
    document.addEventListener('visibilitychange', onVisibility);

    function cleanup() {
      setSnoreStage(null);
      cancelAnimationFrame(raf);
      unsub();
      gotHim.destroy();
      santa.destroy();
      document.removeEventListener('visibilitychange', onVisibility);
    }

    return {
      destroy() {
        live = false;
        cleanup();
      },
      meter: () => meter,
      forceCaught: () => end(() => opts.onCaught()),
      forceWoke: () => end(() => opts.onWoke('meter')),
    };
  };
}
