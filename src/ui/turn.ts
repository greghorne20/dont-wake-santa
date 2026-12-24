/** The ready, instruction, caught, woke and winner screens. */
import { placeholderRoar } from '../audio';
import { config } from '../config';
import { activePlayers, type GameState, playerName } from '../game';
import { INSTRUCTIONS } from '../instructions';
import { vibrate } from '../platform';
import { announce, h, type Screen } from './dom';

const lapLine = (s: GameState) =>
  h('p', { class: 'small lap-line' }, `Lap ${s.lap} · ${activePlayers(s).length} still in`);

export function readyScreen(s: GameState, onShow: () => void): Screen {
  return (root) => {
    const holder = playerName(s, s.holder);
    root.append(
      h(
        'section',
        { class: 'screen ready' },
        lapLine(s),
        h('h1', { class: 'big-name' }, `${holder},`),
        h('p', { class: 'lede' }, 'you’ve got Santa.'),
        h('p', { class: 'small' }, 'Don’t let anyone else see your instruction.'),
        h('div', { class: 'bottom' }, h('button', { class: 'btn primary big', type: 'button', onClick: onShow }, 'Show my instruction')),
      ),
    );
    announce(`${holder}, you've got Santa`);
    return { destroy() {} };
  };
}

export function instructionScreen(s: GameState, on: { skip: () => void; go: () => void }): Screen {
  return (root) => {
    const receiver = playerName(s, s.receiver);
    const text = INSTRUCTIONS[s.card ?? 0]!;
    root.append(
      h(
        'section',
        { class: 'screen instruction' },
        h('p', { class: 'small' }, 'Secret instruction'),
        h('p', { class: 'lede' }, 'Pass Santa to'),
        h('h1', { class: 'big-name' }, receiver),
        h('blockquote', { class: 'card' }, text),
        h(
          'div',
          { class: 'bottom' },
          h('button', { class: 'btn primary big', type: 'button', onClick: on.go }, 'Go'),
          s.skipUsed
            ? h('p', { class: 'small' }, 'Skip used for this turn.')
            : h('button', { class: 'btn link', type: 'button', onClick: on.skip }, 'Skip this one'),
        ),
      ),
    );
    announce(`Pass Santa to ${receiver}. ${text}`);
    return { destroy() {} };
  };
}

export function caughtScreen(s: GameState, onContinue: () => void): Screen {
  return (root) => {
    const last = s.last!;
    const done = () => {
      clearTimeout(timer);
      onContinue();
    };
    const timer = setTimeout(done, config.game.caughtAutoAdvanceMs);
    root.append(
      h(
        'section',
        { class: 'screen caught', onClick: done },
        h('p', { class: 'lede' }, `${playerName(s, last.receiver)} got him!`),
        h('h1', {}, 'Still asleep'),
        h('p', { class: 'small' }, `${playerName(s, last.passer)}’s secret instruction was:`),
        h('blockquote', { class: 'card' }, INSTRUCTIONS[last.card]!),
        h('p', { class: 'small' }, 'Did they really do it? You be the judge.'),
        h('div', { class: 'bottom' }, h('p', { class: 'small' }, 'Tap to continue')),
      ),
    );
    announce(`${playerName(s, last.receiver)} got him. The instruction was: ${INSTRUCTIONS[last.card]}`);
    return { destroy: () => clearTimeout(timer) };
  };
}

export function wokeScreen(s: GameState, onContinue: () => void): Screen {
  return (root) => {
    const last = s.last!;
    const passer = playerName(s, last.passer);
    placeholderRoar();
    vibrate([200, 80, 300]);
    root.append(
      h(
        'section',
        { class: 'screen woke', onClick: onContinue },
        h('h1', { class: 'roar' }, 'HO HO WHO?!'),
        h('p', { class: 'lede' }, last.result === 'timeout' ? 'Time ran out and Santa woke up.' : 'Santa woke up!'),
        h('h2', { class: 'big-name' }, `${passer} is out.`),
        h('p', {}, 'You’re an elf now. Elves may make noise and silly faces, but no touching anyone or Santa.'),
        h('p', { class: 'small' }, `The instruction was: ${INSTRUCTIONS[last.card]}`),
        h('div', { class: 'bottom' }, h('p', { class: 'small' }, 'Tap to continue')),
      ),
    );
    announce(`Santa woke up. ${passer} is out and is an elf now.`);
    return { destroy() {} };
  };
}

export function winnerScreen(s: GameState, on: { playAgain: () => void; changePlayers: () => void }): Screen {
  return (root) => {
    const winner = playerName(s, s.winner);
    root.append(
      h(
        'section',
        { class: 'screen winner' },
        h('p', { class: 'lede' }, 'Santa’s favourite helper'),
        h('h1', { class: 'big-name' }, winner),
        h('p', {}, 'kept Santa asleep the longest!'),
        h(
          'div',
          { class: 'bottom' },
          h('button', { class: 'btn primary big', type: 'button', onClick: on.playAgain }, 'Play again'),
          h('button', { class: 'btn link', type: 'button', onClick: on.changePlayers }, 'Change players'),
        ),
      ),
    );
    announce(`${winner} wins!`);
    return { destroy() {} };
  };
}
