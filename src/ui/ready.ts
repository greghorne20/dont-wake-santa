import { type GameState, playerName } from '../game';
import { lapLine } from './common';
import { announce, h, type Screen } from './dom';
import { createSanta } from './santa';

export function readyScreen(s: GameState, onShow: () => void): Screen {
  return (root) => {
    const holder = playerName(s, s.holder);
    const santa = createSanta(0);
    santa.el.classList.add('santa-small');
    root.append(
      h(
        'section',
        { class: 'screen ready' },
        lapLine(s),
        h('h1', { class: 'big-name' }, holder),
        h('p', { class: 'lede' }, 'you’ve got Santa.'),
        santa.el,
        h('p', { class: 'small' }, 'Keep your instruction secret.'),
        h('div', { class: 'bottom' }, h('button', { class: 'btn primary big', type: 'button', onClick: onShow }, 'Show my instruction')),
      ),
    );
    announce(`${holder}, you've got Santa`);
    return { destroy: () => santa.destroy() };
  };
}
