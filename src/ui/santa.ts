/**
 * A round storybook Santa asleep on his pillow, drawn as inline SVG.
 * Stages (data-stage) are styled in style.css:
 *   0 deep sleep · 1 twitching, frowning · 2 mumbling, shifting · 3 one eye open · 4 awake
 */
import type { SantaStage } from '../detector';

export interface Santa {
  el: HTMLElement;
  setStage(stage: SantaStage): void;
  destroy(): void;
}

let uid = 0;

function svg(id: string): string {
  const g = (n: string) => `${n}-${id}`;
  return `
<svg class="santa-svg" viewBox="0 0 400 400" role="img" aria-hidden="true" focusable="false">
  <defs>
    <radialGradient id="${g('face')}" cx="0.42" cy="0.38" r="0.75">
      <stop offset="0" stop-color="#ffe3cc"/><stop offset="1" stop-color="#f1b08e"/>
    </radialGradient>
    <linearGradient id="${g('hat')}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#ef4f43"/><stop offset="1" stop-color="#b3242a"/>
    </linearGradient>
    <linearGradient id="${g('blanket')}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#3a8a62"/><stop offset="1" stop-color="#1f5039"/>
    </linearGradient>
    <radialGradient id="${g('pillow')}" cx="0.5" cy="0.35" r="0.7">
      <stop offset="0" stop-color="#f4f0ff"/><stop offset="1" stop-color="#bdb3dc"/>
    </radialGradient>
  </defs>

  <g class="s-body">
    <ellipse cx="200" cy="236" rx="184" ry="96" fill="url(#${g('pillow')})"/>

    <g class="s-head">
      <path class="s-hat" fill="url(#${g('hat')})"
        d="M106 160 C104 82 168 42 238 48 C304 54 344 104 354 188 C340 160 318 130 288 118 C298 134 296 148 294 160 Z"/>
      <circle class="s-pom" cx="354" cy="196" r="25" fill="#fbf9ff"/>

      <circle cx="200" cy="208" r="94" fill="url(#${g('face')})"/>
      <circle cx="140" cy="226" r="20" fill="#f08f86" opacity="0.6"/>
      <circle cx="260" cy="226" r="20" fill="#f08f86" opacity="0.6"/>

      <g class="s-beard">
        <g fill="#d9d2ea" transform="translate(0 6)">
          <circle cx="116" cy="250" r="40"/><circle cx="146" cy="292" r="46"/><circle cx="200" cy="314" r="52"/>
          <circle cx="254" cy="292" r="46"/><circle cx="284" cy="250" r="40"/>
        </g>
        <g fill="#fbf9ff">
          <circle cx="116" cy="250" r="40"/><circle cx="146" cy="292" r="46"/><circle cx="200" cy="314" r="52"/>
          <circle cx="254" cy="292" r="46"/><circle cx="284" cy="250" r="40"/><circle cx="200" cy="282" r="50"/>
        </g>
      </g>

      <ellipse class="s-mouth" cx="200" cy="272" rx="9" ry="5" fill="#7a2a2a"/>

      <g class="s-mus">
        <path class="s-mus-l" fill="#ffffff" stroke="#ddd5ec" stroke-width="2"
          d="M200 248 C184 232 148 230 124 252 C144 254 160 270 200 260 Z"/>
        <path class="s-mus-r" fill="#ffffff" stroke="#ddd5ec" stroke-width="2"
          d="M200 248 C216 232 252 230 276 252 C256 254 240 270 200 260 Z"/>
      </g>

      <circle cx="200" cy="234" r="17" fill="#ec9480"/>
      <circle cx="194" cy="228" r="5" fill="#fff" opacity="0.55"/>

      <g class="s-eyes" stroke="#4b2b22" stroke-linecap="round" fill="none">
        <path class="s-eye-cl" stroke-width="5" d="M146 198 q16 13 32 0"/>
        <path class="s-eye-cr" stroke-width="5" d="M222 198 q16 13 32 0"/>
        <g class="s-eye-ol">
          <circle cx="162" cy="196" r="16" fill="#fff" stroke-width="3"/>
          <circle class="s-pupil" cx="162" cy="198" r="7" fill="#2a1712" stroke="none"/>
        </g>
        <g class="s-eye-or">
          <circle cx="238" cy="196" r="16" fill="#fff" stroke-width="3"/>
          <circle class="s-pupil" cx="238" cy="198" r="7" fill="#2a1712" stroke="none"/>
        </g>
      </g>

      <g class="s-brows" stroke="#fbf9ff" stroke-width="11" stroke-linecap="round" fill="none">
        <path class="s-brow-l" d="M140 174 q22 -13 44 -2"/>
        <path class="s-brow-r" d="M216 172 q22 -11 44 2"/>
      </g>

      <rect x="98" y="140" width="204" height="38" rx="19" fill="#d9d2ea"/>
      <rect x="98" y="136" width="204" height="36" rx="18" fill="#fbf9ff"/>
    </g>

    <path class="s-blanket" fill="url(#${g('blanket')})"
      d="M4 336 C70 304 146 322 200 316 C262 310 326 298 396 330 L396 372 Q396 398 370 398 L30 398 Q4 398 4 372 Z"/>
    <g stroke="#2b6a4b" stroke-width="5" opacity="0.6" stroke-linecap="round">
      <path d="M70 324 L60 394"/><path d="M150 320 L146 396"/><path d="M250 314 L254 396"/><path d="M330 314 L340 394"/>
    </g>
    <path fill="none" stroke="#f3eefa" stroke-width="16" stroke-linecap="round"
      d="M8 334 C70 304 146 322 200 316 C262 310 326 298 392 328"/>
  </g>

  <g class="s-zzz" fill="#cfe0ff" font-weight="700" font-family="Fredoka, ui-rounded, system-ui, sans-serif">
    <text class="z1" x="292" y="104" font-size="26">z</text>
    <text class="z2" x="318" y="74" font-size="34">z</text>
    <text class="z3" x="348" y="40" font-size="42">Z</text>
  </g>

  <text class="s-mumble" x="40" y="112" font-size="30" font-weight="600" fill="#ffe9c7"
    font-family="Fredoka, ui-rounded, system-ui, sans-serif">mrmph…</text>

  <g class="s-alarm" stroke="#ffd166" stroke-width="9" stroke-linecap="round">
    <path d="M60 120 L28 96"/><path d="M48 176 L10 172"/><path d="M90 74 L72 40"/>
    <path d="M340 92 L374 64"/><path d="M366 140 L396 128"/>
  </g>
</svg>`;
}

export function createSanta(stage: SantaStage = 0): Santa {
  const el = document.createElement('div');
  el.className = 'santa';
  el.innerHTML = svg(String(++uid));
  el.dataset.stage = String(stage);
  return {
    el,
    setStage(s) {
      el.dataset.stage = String(s);
    },
    destroy() {},
  };
}
