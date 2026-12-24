/** Santa's face. Placeholder for step 2; the storybook art arrives in step 3. */
import type { SantaStage } from '../detector';
import { h } from './dom';

export interface Santa {
  el: HTMLElement;
  setStage(stage: SantaStage): void;
  destroy(): void;
}

const FACES = ['Zzz', 'zZ…', 'mmf', 'o_-', 'O_O'];

export function createSanta(): Santa {
  const el = h('div', { class: 'santa-placeholder stage-0', 'aria-hidden': 'true' }, FACES[0]);
  return {
    el,
    setStage(stage) {
      el.className = `santa-placeholder stage-${stage}`;
      el.textContent = FACES[stage]!;
    },
    destroy() {},
  };
}
