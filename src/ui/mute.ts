import { isMuted, setMuted } from '../audio';

const ON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/></svg>';
const OFF = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/><path d="M16 9l5 6M21 9l-5 6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';

export function mountMuteButton(): void {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'mute';
  const sync = () => {
    const m = isMuted();
    btn.innerHTML = m ? OFF : ON;
    btn.setAttribute('aria-label', m ? 'Sound off. Tap to turn on' : 'Sound on. Tap to mute');
    btn.setAttribute('aria-pressed', String(m));
  };
  btn.addEventListener('click', () => {
    setMuted(!isMuted());
    sync();
  });
  sync();
  document.body.append(btn);
}
