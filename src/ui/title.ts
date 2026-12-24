import { h, type Screen } from './dom';

export function titleScreen(opts: { desktop: boolean; allowDesktop: boolean; onStart: () => void }): Screen {
  return (root) => {
    const showStart = !opts.desktop || opts.allowDesktop;
    root.append(
      h(
        'section',
        { class: 'screen title' },
        h('div', { class: 'santa-placeholder', 'aria-hidden': 'true' }, 'Zzz'),
        h('h1', {}, "Don't Wake Santa"),
        h('p', { class: 'lede' }, 'Pass the sleeping Santa. Jostle him and you’re out.'),
        opts.desktop ? h('p', { class: 'notice' }, 'Open this on a phone.') : null,
        showStart ? h('button', { class: 'btn primary big', type: 'button', onClick: opts.onStart }, 'Start') : null,
      ),
    );
    return { destroy() {} };
  };
}
