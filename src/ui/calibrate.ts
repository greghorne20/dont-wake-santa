import { type Calibration, Calibrator } from '../calibration';
import { config } from '../config';
import type { MotionSensor } from '../sensor';
import { announce, h, type Screen } from './dom';

export function calibrateScreen(opts: {
  sensor: MotionSensor;
  onDone: (c: Calibration) => void;
  onSkip: () => void;
}): Screen {
  return (root) => {
    const heading = h('h1', {}, 'Tune Santa to this phone');
    const text = h('p', { class: 'lede' });
    const bar = h('div', { class: 'progress-fill' });
    const progress = h('div', { class: 'progress', 'aria-hidden': 'true' }, bar);
    const primary = h('button', { class: 'btn primary big', type: 'button' });
    const skip = h('button', { class: 'btn link', type: 'button', onClick: opts.onSkip }, 'Skip, use defaults');
    const details = h('p', { class: 'small' });
    root.append(h('section', { class: 'screen calibrate' }, heading, text, progress, details, primary, skip));

    let cal: Calibrator | null = null;
    let unsub: (() => void) | null = null;
    let raf = 0;
    let lastPhase = '';

    const intro = () => {
      text.textContent = `Hold the phone in your hand the way you’ll pass it. Keep it still for ${config.calibration.stillMs / 1000} seconds, then give it one gentle shake when asked.`;
      progress.hidden = true;
      primary.textContent = 'Begin';
      primary.hidden = false;
      primary.onclick = begin;
    };

    const begin = () => {
      cal = new Calibrator();
      unsub?.();
      unsub = opts.sensor.subscribe((r) => {
        if (r.usable) cal?.push(r.a, r.t);
      });
      primary.hidden = true;
      progress.hidden = false;
      lastPhase = '';
      loop();
    };

    const loop = () => {
      if (!cal) return;
      bar.style.transform = `scaleX(${cal.progress})`;
      if (cal.phase !== lastPhase) {
        lastPhase = cal.phase;
        render(cal);
      }
      if (cal.phase === 'still' || cal.phase === 'shake') raf = requestAnimationFrame(loop);
    };

    const render = (c: Calibrator) => {
      switch (c.phase) {
        case 'still':
          heading.textContent = 'Hold still…';
          text.textContent = 'Keep Santa nice and steady.';
          break;
        case 'shake':
          heading.textContent = 'Now one gentle shake!';
          text.textContent = 'Just one, like waking someone politely.';
          break;
        case 'retry':
          heading.textContent = 'A little firmer';
          text.textContent = 'That shake was too gentle to measure. Try one gentle shake, just a bit bigger.';
          details.textContent = `Peak ${c.lastPeak.toFixed(1)} m/s²`;
          progress.hidden = true;
          primary.textContent = 'Try again';
          primary.hidden = false;
          primary.onclick = () => {
            c.retryShake();
            primary.hidden = true;
            progress.hidden = false;
            details.textContent = '';
            lastPhase = '';
            loop();
          };
          break;
        case 'done': {
          const r = c.result!;
          heading.textContent = 'All set';
          text.textContent = 'Santa is tuned to this phone.';
          details.textContent = `Dead zone ${r.deadZone.toFixed(2)} m/s² · gain scale ${r.gainScale.toFixed(2)} · peak ${c.lastPeak.toFixed(1)} m/s²`;
          progress.hidden = true;
          skip.hidden = true;
          primary.textContent = 'Continue';
          primary.hidden = false;
          primary.onclick = () => opts.onDone(r);
          break;
        }
      }
      announce(heading.textContent ?? '');
    };

    intro();
    return {
      destroy() {
        cancelAnimationFrame(raf);
        unsub?.();
      },
    };
  };
}
