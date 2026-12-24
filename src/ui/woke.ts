import { roar } from '../audio';
import { type GameState, playerName } from '../game';
import { INSTRUCTIONS } from '../instructions';
import { vibrate } from '../platform';
import { announce, h, type Screen } from './dom';
import { createSanta } from './santa';

export function wokeScreen(s: GameState, onContinue: () => void): Screen {
  return (root) => {
    const last = s.last!;
    const passer = playerName(s, last.passer);
    const santa = createSanta(4);
    roar();
    vibrate([180, 60, 180, 60, 400]);
    root.classList.add('shake');
    const unshake = setTimeout(() => root.classList.remove('shake'), 700);
    root.append(
      h(
        'section',
        { class: 'screen woke', onClick: onContinue },
        h('h1', { class: 'roar' }, 'HO HO WHO?!'),
        santa.el,
        h('p', { class: 'lede' }, last.result === 'timeout' ? 'Too slow! Santa woke up.' : 'Santa woke up!'),
        h('h2', { class: 'big-name' }, `${passer} is out`),
        h('p', { class: 'elf' }, 'You’re an elf now. Elves can make noise and silly faces, but no touching anyone or Santa.'),
        h('p', { class: 'small' }, `The instruction was: ${INSTRUCTIONS[last.card]}`),
        h('div', { class: 'bottom' }, h('p', { class: 'small' }, 'Tap to continue')),
      ),
    );
    announce(`Ho ho who! Santa woke up. ${passer} is out and is an elf now.`);
    return {
      destroy() {
        clearTimeout(unshake);
        root.classList.remove('shake');
        santa.destroy();
      },
    };
  };
}
