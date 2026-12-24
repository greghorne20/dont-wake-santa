/**
 * Step-1 test bench: a practice pass with the real meter, timer, grace period and
 * "Got him" button, so the feel can be tuned on a phone before the game exists.
 */
import { placeholderRoar, tone } from '../audio';
import { config } from '../config';
import { lapMultiplier, type SantaStage, santaStage, stepMeter } from '../detector';
import { vibrate } from '../platform';
import type { MotionSensor } from '../sensor';
import { meterParams } from '../tuning';
import { announce, h, type Screen } from './dom';
import { createHoldButton } from './holdButton';

const STAGE_LABELS = ['Deep sleep', 'Mustache twitching', 'Mumbling, shifting', 'One eye open!', 'HO HO WHO?!'];

type PassState = 'idle' | 'grace' | 'passing' | 'caught' | 'woke' | 'timeout' | 'cancelled';

export function practiceScreen(opts: { sensor: MotionSensor; onRecalibrate: () => void }): Screen {
  return (root) => {
    const g = config.game;
    let state: PassState = 'idle';
    let meter = 0;
    let peak = 0;
    let stage: SantaStage = 0;
    let lap = 1;
    let goAt = 0;
    let lastBeepStage: SantaStage = 0;

    const lapLabel = h('span', { class: 'lap-label' });
    const lapRow = h(
      'div',
      { class: 'row lap-row' },
      h('button', { class: 'btn small', type: 'button', onClick: () => setLap(lap - 1), 'aria-label': 'Previous lap' }, '−'),
      lapLabel,
      h('button', { class: 'btn small', type: 'button', onClick: () => setLap(lap + 1), 'aria-label': 'Next lap' }, '+'),
    );
    const face = h('div', { class: 'santa-placeholder stage-0', 'aria-hidden': 'true' }, 'Zzz');
    const stageLabel = h('p', { class: 'stage-label' }, STAGE_LABELS[0]);
    const meterFill = h('div', { class: 'meter-fill' });
    const meterBar = h('div', { class: 'meter', role: 'meter', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-label': 'Wake meter' }, meterFill);
    const meterNum = h('p', { class: 'meter-num' }, '0');
    const status = h('p', { class: 'status' }, 'Practice pass. Hand Santa to someone carefully.');
    const timer = h('p', { class: 'timer' }, '');
    const startBtn = h('button', { class: 'btn primary big', type: 'button', onClick: () => startPass() }, 'Go');
    const gotHim = createHoldButton({
      label: 'Got him',
      holdMs: g.gotHimHoldMs,
      onComplete: () => finish('caught'),
    });
    const recal = h('button', { class: 'btn link', type: 'button', onClick: opts.onRecalibrate }, 'Recalibrate');

    root.append(
      h(
        'section',
        { class: 'screen practice' },
        lapRow,
        face,
        stageLabel,
        meterBar,
        meterNum,
        timer,
        status,
        h('div', { class: 'bottom' }, startBtn, gotHim.el, recal),
      ),
    );

    const setLap = (n: number) => {
      lap = Math.max(1, Math.min(10, n));
      lapLabel.textContent = `Lap ${lap} · ×${lapMultiplier(lap).toFixed(2)}`;
    };
    setLap(1);

    const showControls = () => {
      const active = state === 'grace' || state === 'passing';
      startBtn.hidden = active;
      gotHim.el.hidden = !active;
      recal.hidden = active;
      lapRow.classList.toggle('dim', active);
    };

    const startPass = () => {
      meter = 0;
      peak = 0;
      stage = 0;
      lastBeepStage = 0;
      goAt = performance.now();
      state = 'grace';
      gotHim.setEnabled(false);
      status.textContent = 'Passing…';
      announce('Pass started');
      showControls();
    };

    const finish = (s: 'caught' | 'woke' | 'timeout' | 'cancelled') => {
      if (state !== 'grace' && state !== 'passing') return;
      state = s;
      gotHim.setEnabled(false);
      const pk = `peak ${peak.toFixed(0)}`;
      if (s === 'caught') {
        status.textContent = `Caught! Santa slept through it (${pk}).`;
        tone(660, 150);
        setTimeout(() => tone(880, 200), 120);
      } else if (s === 'woke') {
        meter = 100;
        status.textContent = 'HO HO WHO?! Santa woke up.';
        placeholderRoar();
        vibrate([200, 80, 300]);
        root.classList.add('shake');
        setTimeout(() => root.classList.remove('shake'), 500);
      } else if (s === 'timeout') {
        status.textContent = `Time’s up! Santa woke up (${pk}).`;
        placeholderRoar();
        vibrate(300);
      } else {
        status.textContent = 'Pass cancelled because the page was hidden. Nobody is out.';
      }
      announce(status.textContent);
      startBtn.textContent = 'Go again';
      showControls();
    };

    const unsub = opts.sensor.subscribe((r) => {
      if (state !== 'passing') return;
      meter = stepMeter(meter, r.a, r.dt, meterParams(lapMultiplier(lap), gotHim.holding));
      peak = Math.max(peak, meter);
      if (meter >= 100) finish('woke');
    });

    let raf = 0;
    const frame = () => {
      const now = performance.now();
      if (state === 'grace' && now - goAt >= g.graceMs) state = 'passing';
      if (state === 'grace' || state === 'passing') {
        if (now - goAt >= g.gotHimDisabledMs && gotHim.el.disabled) gotHim.setEnabled(true);
        const left = g.passMs - Math.max(0, now - goAt - g.graceMs);
        timer.textContent = `${Math.ceil(left / 1000)}s`;
        if (left <= 0) finish('timeout');
      } else if (state === 'idle') {
        timer.textContent = '';
      }

      const next = santaStage(meter, stage);
      if (next !== stage) {
        stage = next;
        face.className = `santa-placeholder stage-${stage}`;
        face.textContent = ['Zzz', 'zZ…', 'mmf', 'o_-', 'O_O'][stage]!;
        stageLabel.textContent = STAGE_LABELS[stage]!;
        if (stage > lastBeepStage && stage < 4) tone(200 + stage * 120, 80, 'triangle', 0.15);
        lastBeepStage = Math.max(lastBeepStage, stage) as SantaStage;
      }
      meterFill.style.transform = `scaleX(${meter / 100})`;
      meterBar.setAttribute('aria-valuenow', meter.toFixed(0));
      meterNum.textContent = meter.toFixed(0);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') finish('cancelled');
    };
    document.addEventListener('visibilitychange', onVisibility);

    showControls();

    return {
      destroy() {
        cancelAnimationFrame(raf);
        unsub();
        gotHim.destroy();
        document.removeEventListener('visibilitychange', onVisibility);
      },
      meter: () => meter,
      forceCaught: () => finish('caught'),
      forceWoke: () => finish('woke'),
    };
  };
}
