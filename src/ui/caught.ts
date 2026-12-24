import { chime } from '../audio';
import { config } from '../config';
import { type GameState, playerName } from '../game';
import { INSTRUCTIONS } from '../instructions';
import { announce, h, type Screen } from './dom';

export function caughtScreen(s: GameState, onContinue: () => void): Screen {
  return (root) => {
    const last = s.last!;
    const text = INSTRUCTIONS[last.card]!;
    let done = false;
    const next = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      onContinue();
    };
    const timer = setTimeout(next, config.game.caughtAutoAdvanceMs);
    chime();
    root.append(
      h(
        'section',
        { class: 'screen caught', onClick: next },
        h('p', { class: 'lede' }, `${playerName(s, last.receiver)} got him!`),
        h('h1', {}, 'Still asleep'),
        h('div', { class: 'card' }, h('p', { class: 'card-label' }, `${playerName(s, last.passer)}’s instruction was`), h('p', { class: 'card-text' }, text)),
        h('p', { class: 'small' }, 'Did they really do it? You be the judge.'),
        h('div', { class: 'bottom' }, h('div', { class: 'auto-bar' }), h('p', { class: 'small' }, 'Tap to continue')),
      ),
    );
    announce(`${playerName(s, last.receiver)} got him. The instruction was: ${text}`);
    return { destroy: () => clearTimeout(timer) };
  };
}
