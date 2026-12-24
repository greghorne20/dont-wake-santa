import { activePlayers, type GameState } from '../game';
import { h } from './dom';

export const lapLine = (s: GameState) =>
  h('p', { class: 'small lap-line' }, `Lap ${s.lap} · ${activePlayers(s).length} still in`);
