import { h, type Screen } from './dom';
import { createSanta } from './santa';

export function titleScreen(opts: { desktop: boolean; allowDesktop: boolean; onStart: () => void }): Screen {
  return (root) => {
    const showStart = !opts.desktop || opts.allowDesktop;
    const santa = createSanta(0);
    root.append(
      h(
        'section',
        { class: 'screen title' },
        h('h1', { class: 'logo' }, 'Don’t Wake', h('br'), 'Santa'),
        santa.el,
        h('p', { class: 'lede' }, 'Pass the sleeping Santa around the room. Wobble him too much and he wakes up!'),
        opts.desktop ? h('p', { class: 'notice' }, 'Open this on a phone.') : null,
        h(
          'div',
          { class: 'bottom' },
          showStart ? h('button', { class: 'btn primary big', type: 'button', onClick: opts.onStart }, 'Start') : null,
          h('p', { class: 'small' }, 'One phone · 2 to 12 players'),
        ),
      ),
    );
    return { destroy: () => santa.destroy() };
  };
}
