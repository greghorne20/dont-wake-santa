import { config } from '../config';
import { canStart, cleanNames } from '../game';
import { announce, h, type Screen } from './dom';

export function setupScreen(opts: {
  names: string[];
  ios: boolean;
  calibrated: boolean;
  onContinue: (names: string[]) => void;
  onRecalibrate: (names: string[]) => void;
}): Screen {
  return (root) => {
    let names = cleanNames(opts.names);

    const input = h('input', {
      type: 'text',
      class: 'name-input allow-select',
      placeholder: 'Add a name',
      maxlength: 24,
      autocomplete: 'off',
      autocapitalize: 'words',
      enterkeyhint: 'done',
      'aria-label': 'Player name',
    });
    const addBtn = h('button', { class: 'btn', type: 'submit' }, 'Add');
    const form = h('form', { class: 'add-row' }, input, addBtn);
    const list = h('ul', { class: 'names', 'aria-label': 'Players' });
    const hint = h('p', { class: 'small' });
    const cont = h('button', { class: 'btn primary big', type: 'button' }, 'Continue');

    const render = () => {
      list.replaceChildren(
        ...names.map((name, i) =>
          h(
            'li',
            {},
            h('span', {}, name),
            h(
              'button',
              {
                class: 'btn small remove',
                type: 'button',
                'aria-label': `Remove ${name}`,
                onClick: () => {
                  names = names.filter((_, j) => j !== i);
                  render();
                  announce(`${name} removed`);
                },
              },
              '✕',
            ),
          ),
        ),
      );
      const full = names.length >= config.game.maxPlayers;
      input.disabled = full;
      addBtn.disabled = full;
      cont.disabled = !canStart(names);
      hint.textContent = full
        ? `That's the maximum of ${config.game.maxPlayers} players.`
        : names.length < config.game.minPlayers
          ? `Add at least ${config.game.minPlayers} players.`
          : `${names.length} players`;
    };

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = input.value.trim();
      if (!name) return;
      const next = cleanNames([...names, name]);
      if (next.length === names.length) {
        hint.textContent = `${name} is already playing.`;
        return;
      }
      names = next;
      input.value = '';
      render();
      announce(`${name} added`);
      input.focus();
    });

    cont.addEventListener('click', () => {
      if (canStart(names)) opts.onContinue(names);
    });

    root.append(
      h(
        'section',
        { class: 'screen setup' },
        h('h1', {}, 'Who’s playing?'),
        form,
        list,
        hint,
        h(
          'ul',
          { class: 'tips' },
          h('li', {}, 'Play over something soft, and pick another card if one doesn’t suit you.'),
          opts.ios ? h('li', {}, 'iPhone: turn on Portrait Lock, and switch the ringer on so you can hear Santa.') : null,
        ),
        h(
          'div',
          { class: 'bottom' },
          cont,
          h(
            'button',
            { class: 'btn link', type: 'button', onClick: () => opts.onRecalibrate(names) },
            opts.calibrated ? 'Recalibrate' : 'Calibrate',
          ),
        ),
      ),
    );
    // #app normally blocks touch scrolling; the setup list may need to scroll.
    root.classList.add('scrollable');
    render();
    return {
      destroy() {
        root.classList.remove('scrollable');
      },
    };
  };
}
