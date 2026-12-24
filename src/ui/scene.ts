/** The night-time bedroom behind every screen: a moonlit window and a warm fire glow. */

export function mountScene(): void {
  const scene = document.createElement('div');
  scene.className = 'scene';
  scene.setAttribute('aria-hidden', 'true');
  scene.innerHTML = `
    <div class="scene-glow"></div>
    <svg class="scene-window" viewBox="0 0 120 150">
      <rect x="4" y="4" width="112" height="142" rx="56" fill="#3b2f63"/>
      <rect x="12" y="12" width="96" height="126" rx="48" fill="#0f1b42"/>
      <circle cx="78" cy="50" r="16" fill="#fff6d8"/>
      <circle cx="86" cy="44" r="14" fill="#0f1b42"/>
      <g fill="#fff">
        <circle cx="34" cy="40" r="1.8"/><circle cx="52" cy="84" r="1.4"/><circle cx="88" cy="96" r="1.8"/>
        <circle cx="30" cy="110" r="1.2"/><circle cx="64" cy="30" r="1.2"/>
      </g>
      <path d="M60 12 V138 M12 78 H108" stroke="#3b2f63" stroke-width="5"/>
      <path d="M4 60 Q24 90 10 146 L4 146 Z M116 60 Q96 90 110 146 L116 146 Z" fill="#7a2a3a"/>
    </svg>
    <div class="scene-floor"></div>`;
  document.body.prepend(scene);
}
