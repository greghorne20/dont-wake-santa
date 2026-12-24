import { pop } from '../audio';
import { type GameState, playerName } from '../game';
import { INSTRUCTIONS } from '../instructions';
import { announce, h, type Screen } from './dom';

export function instructionScreen(s: GameState, on: { skip: () => void; go: () => void }): Screen {
  return (root) => {
    const receiver = playerName(s, s.receiver);
    const text = INSTRUCTIONS[s.card ?? 0]!;
    root.append(
      h(
        'section',
        { class: 'screen instruction' },
        h('p', { class: 'lede' }, 'Pass Santa to'),
        h('h1', { class: 'big-name' }, receiver),
        h('div', { class: 'card' }, h('p', { class: 'card-label' }, 'Secret instruction'), h('p', { class: 'card-text' }, text)),
        h(
          'div',
          { class: 'bottom' },
          h(
            'button',
            {
              class: 'btn primary big',
              type: 'button',
              onClick: () => {
                pop();
                on.go();
              },
            },
            'Go',
          ),
          s.skipUsed
            ? h('p', { class: 'small' }, 'You’ve used your skip this turn.')
            : h('button', { class: 'btn link', type: 'button', onClick: on.skip }, 'Pick another card'),
        ),
      ),
    );
    announce(`Pass Santa to ${receiver}. ${text}`);
    return { destroy() {} };
  };
}
