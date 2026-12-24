import { fanfare } from '../audio';
import { type GameState, playerName } from '../game';
import { announce, h, type Screen } from './dom';
import { createSanta } from './santa';

export function winnerScreen(s: GameState, on: { playAgain: () => void; changePlayers: () => void }): Screen {
  return (root) => {
    const winner = playerName(s, s.winner);
    const santa = createSanta(0);
    santa.el.classList.add('santa-small');
    fanfare();
    root.append(
      h(
        'section',
        { class: 'screen winner' },
        h('p', { class: 'lede' }, 'Santa’s favourite helper is'),
        h('h1', { class: 'big-name winner-name' }, winner),
        santa.el,
        h('p', {}, 'Last one standing. Merry Christmas!'),
        h(
          'div',
          { class: 'bottom' },
          h('button', { class: 'btn primary big', type: 'button', onClick: on.playAgain }, 'Play again'),
          h('button', { class: 'btn link', type: 'button', onClick: on.changePlayers }, 'Change players'),
        ),
      ),
    );
    announce(`${winner} wins!`);
    return { destroy: () => santa.destroy() };
  };
}
