/** ?debug overlay. Loaded only when the URL has ?debug. */
import { config } from './config';
import type { MotionSample, Vec3 } from './detector';
import type { MotionSensor } from './sensor';
import { tuning } from './tuning';
import { h } from './ui/dom';

export interface DebugHooks {
  sensor: MotionSensor;
  getMeter(): number | null;
  forceCaught(): void;
  forceWoke(): void;
  forceUnavailable(): void;
}

const HISTORY_MS = 5000;
const RECORD_MS = 10_000;

const r3 = (v: number | null) => (v === null ? null : Math.round(v * 1000) / 1000);
const roundVec = (v: Vec3 | null): Vec3 | null => (v ? { x: r3(v.x), y: r3(v.y), z: r3(v.z) } : null);

async function copyText(text: string, out: HTMLTextAreaElement): Promise<string> {
  out.value = text;
  out.hidden = false;
  try {
    await navigator.clipboard.writeText(text);
    return 'Copied';
  } catch {
    out.focus();
    out.select();
    try {
      if (document.execCommand('copy')) return 'Copied';
    } catch {
      // fall through
    }
    return 'Select the text below and copy it';
  }
}

export function mountDebug(hooks: DebugHooks): void {
  const { sensor } = hooks;
  const history: { t: number; a: number; meter: number | null }[] = [];
  let recording: MotionSample[] | null = null;
  let recordStart = 0;
  let lastRecording: MotionSample[] | null = null;

  const readout = h('pre', { class: 'dbg-readout' });
  const canvas = h('canvas', { class: 'dbg-graph', height: 90 });
  const out = h('textarea', { class: 'dbg-out allow-select', readonly: true, rows: 4, hidden: true });
  const msg = h('span', { class: 'dbg-msg' });

  const slider = (label: string, key: 'deadZone' | 'gain' | 'drain' | 'gainScale', min: number, max: number, step: number) => {
    const value = h('span', { class: 'dbg-val' });
    const input = h('input', { type: 'range', min, max, step });
    input.value = String(tuning[key]);
    input.addEventListener('input', () => (tuning[key] = Number(input.value)));
    const sync = () => {
      if (document.activeElement !== input) input.value = String(tuning[key]);
      value.textContent = tuning[key].toFixed(2);
    };
    return { el: h('label', { class: 'dbg-slider' }, h('span', {}, label), input, value), sync };
  };

  const lapValue = h('span', { class: 'dbg-val' });
  const lapInput = h('input', { type: 'range', min: 0.5, max: 3, step: 0.05, value: '1' });
  const lapAuto = h('input', { type: 'checkbox', checked: true });
  lapInput.addEventListener('input', () => {
    lapAuto.checked = false;
    tuning.lapMultiplierOverride = Number(lapInput.value);
  });
  lapAuto.addEventListener('change', () => {
    tuning.lapMultiplierOverride = lapAuto.checked ? null : Number(lapInput.value);
  });

  const sliders = [
    slider('Dead zone', 'deadZone', 0, 5, 0.05),
    slider('Gain', 'gain', 0, 60, 0.5),
    slider('Gain scale', 'gainScale', 0.3, 2, 0.05),
    slider('Drain', 'drain', 0, 30, 0.5),
  ];

  const btn = (label: string, fn: () => void) => h('button', { class: 'btn small', type: 'button', onClick: fn }, label);

  const recordBtn = btn('Record 10 s', () => {
    recording = [];
    recordStart = performance.now();
    recordBtn.disabled = true;
    copyRecBtn.disabled = true;
    msg.textContent = 'Recording…';
  });
  const copyRecBtn = btn('Copy recording', async () => {
    if (!lastRecording) return;
    const t0 = lastRecording[0]?.t ?? 0;
    const samples = lastRecording.map((s) => ({ t: r3(s.t - t0), acc: roundVec(s.acc), accG: roundVec(s.accG) }));
    const json = JSON.stringify({ recordedAt: new Date().toISOString(), userAgent: navigator.userAgent, samples });
    msg.textContent = await copyText(json, out);
  });
  copyRecBtn.disabled = true;

  const copyConfig = btn('Copy config', async () => {
    const json = JSON.stringify(
      {
        motion: { ...config.motion, deadZone: tuning.deadZone, gain: tuning.gain, gainScale: tuning.gainScale, drain: tuning.drain },
        lapMultiplierOverride: tuning.lapMultiplierOverride,
        userAgent: navigator.userAgent,
      },
      null,
      2,
    );
    msg.textContent = await copyText(json, out);
  });

  const controls = h(
    'div',
    { class: 'dbg-controls' },
    ...sliders.map((s) => s.el),
    h('label', { class: 'dbg-slider' }, h('span', {}, 'Lap mult'), lapInput, lapValue),
    h('label', { class: 'dbg-check' }, lapAuto, ' use real lap'),
    h(
      'div',
      { class: 'dbg-buttons' },
      copyConfig,
      recordBtn,
      copyRecBtn,
      btn('Force caught', hooks.forceCaught),
      btn('Force woke', hooks.forceWoke),
      btn('Sensor off', hooks.forceUnavailable),
    ),
    msg,
    out,
  );

  // Readout and graph let taps through to the game; controls open on demand.
  const panel = h('div', { class: 'dbg-panel' }, readout, canvas);
  controls.hidden = true;
  const toggle = h('button', { class: 'dbg-toggle', type: 'button' }, 'controls ▸');
  const hideBtn = h('button', { class: 'dbg-toggle', type: 'button' }, 'hide');
  toggle.addEventListener('click', () => {
    controls.hidden = !controls.hidden;
    toggle.textContent = controls.hidden ? 'controls ▸' : 'controls ▾';
  });
  hideBtn.addEventListener('click', () => {
    panel.hidden = !panel.hidden;
    if (panel.hidden) controls.hidden = true;
    hideBtn.textContent = panel.hidden ? 'debug' : 'hide';
    toggle.hidden = panel.hidden;
  });
  document.body.append(h('div', { class: 'dbg' }, h('div', { class: 'dbg-bar' }, toggle, hideBtn), panel, controls));

  sensor.subscribe((r, s) => {
    history.push({ t: r.t, a: r.a, meter: hooks.getMeter() });
    while (history.length && r.t - history[0]!.t > HISTORY_MS) history.shift();
    if (recording) {
      recording.push(s);
      if (performance.now() - recordStart >= RECORD_MS) {
        lastRecording = recording;
        recording = null;
        recordBtn.disabled = false;
        copyRecBtn.disabled = false;
        msg.textContent = `Recorded ${lastRecording.length} samples. Tap Copy recording.`;
      }
    }
  });

  const fmtVec = (v: Vec3 | null | undefined) =>
    v ? [v.x, v.y, v.z].map((n) => (n === null ? '  null' : n.toFixed(2).padStart(6))).join(' ') : 'null';

  const draw = () => {
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth;
    const hgt = canvas.clientHeight;
    if (canvas.width !== Math.round(w * dpr)) canvas.width = Math.round(w * dpr);
    if (canvas.height !== Math.round(hgt * dpr)) canvas.height = Math.round(hgt * dpr);
    if (!ctx || w === 0) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, hgt);
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(0, 0, w, hgt);
    const maxA = Math.max(8, tuning.deadZone * 3, ...history.map((p) => p.a));
    const tEnd = history.length ? history[history.length - 1]!.t : 0;
    const x = (t: number) => w - ((tEnd - t) / HISTORY_MS) * w;
    const yA = (a: number) => hgt - (a / maxA) * hgt;

    // dead zone
    ctx.strokeStyle = '#ff6b6b';
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(0, yA(tuning.deadZone));
    ctx.lineTo(w, yA(tuning.deadZone));
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    history.forEach((p, i) => (i ? ctx.lineTo(x(p.t), yA(p.a)) : ctx.moveTo(x(p.t), yA(p.a))));
    ctx.stroke();

    ctx.strokeStyle = '#ffd166';
    ctx.beginPath();
    let started = false;
    for (const p of history) {
      if (p.meter === null) continue;
      const y = hgt - (p.meter / 100) * hgt;
      if (started) ctx.lineTo(x(p.t), y);
      else ctx.moveTo(x(p.t), y), (started = true);
    }
    ctx.stroke();

    ctx.fillStyle = '#ccc';
    ctx.font = '10px ui-monospace, monospace';
    ctx.fillText(`a (white, 0–${maxA.toFixed(0)})  dead zone (red)  meter (yellow, 0–100)`, 4, 11);
  };

  const frame = () => {
    if (!panel.hidden || !controls.hidden) {
      const r = sensor.last;
      const s = sensor.lastSample;
      const meter = hooks.getMeter();
      readout.textContent = [
        `source  ${r?.source ?? '—'}${r && !r.usable ? ' (not usable yet)' : ''}`,
        `rate    ${sensor.eventRate.toFixed(0)} Hz`,
        `acc     ${fmtVec(s?.acc)}`,
        `accG    ${fmtVec(s?.accG)}`,
        `raw |v| ${r ? r.raw.toFixed(2) : '—'}   a ${r ? r.a.toFixed(2) : '—'} m/s²`,
        `meter   ${meter === null ? '—' : meter.toFixed(1)}   dz ${tuning.deadZone.toFixed(2)}  gs ${tuning.gainScale.toFixed(2)}`,
      ].join('\n');
      for (const s of sliders) s.sync();
      if (document.activeElement !== lapInput && tuning.lapMultiplierOverride !== null) lapInput.value = String(tuning.lapMultiplierOverride);
      lapValue.textContent = tuning.lapMultiplierOverride === null ? 'lap' : tuning.lapMultiplierOverride.toFixed(2);
      draw();
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
