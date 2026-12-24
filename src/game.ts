/**
 * Pure game state machine: no DOM, no clock. Randomness comes in as a function.
 *
 * ready -> instruction -> passing -> caught -> ready
 *                                 \-> woke -> ready | winner
 */
import { config } from './config';
import { lapMultiplier } from './detector';
import { type Deck, drawCard, INSTRUCTIONS, newDeck, type Rng } from './instructions';

export interface Player {
  id: number;
  name: string;
  active: boolean;
  /** Times this player has been the passer. */
  turns: number;
}

export type Phase = 'ready' | 'instruction' | 'passing' | 'caught' | 'woke' | 'winner';

export interface PassOutcome {
  passer: number;
  receiver: number;
  card: number;
  result: 'caught' | 'meter' | 'timeout';
}

export interface GameState {
  phase: Phase;
  players: Player[];
  holder: number;
  receiver: number | null;
  /** Who just passed to the holder; avoided as the next receiver. */
  lastPasser: number | null;
  card: number | null;
  skipUsed: boolean;
  deck: Deck;
  lap: number;
  lapAttempts: number;
  /** Players active when the current lap began. */
  lapSize: number;
  last: PassOutcome | null;
  winner: number | null;
}

export type Action =
  | { type: 'showInstruction' }
  | { type: 'skip' }
  | { type: 'go' }
  | { type: 'caught' }
  | { type: 'woke'; reason: 'meter' | 'timeout' }
  | { type: 'cancel' }
  | { type: 'continue' };

/** Trims, drops blanks and case-insensitive duplicates, caps the count. */
export function cleanNames(names: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of names) {
    const name = raw.trim().replace(/\s+/g, ' ').slice(0, 24);
    const key = name.toLocaleLowerCase();
    if (!name || seen.has(key)) continue;
    seen.add(key);
    out.push(name);
    if (out.length >= config.game.maxPlayers) break;
  }
  return out;
}

export function canStart(names: readonly string[]): boolean {
  return cleanNames(names).length >= config.game.minPlayers;
}

export function newGame(names: readonly string[], rng: Rng, deckSize = INSTRUCTIONS.length): GameState {
  const clean = cleanNames(names);
  if (clean.length < config.game.minPlayers) throw new Error('Need at least two players');
  const players = clean.map((name, id) => ({ id, name, active: true, turns: 0 }));
  return {
    phase: 'ready',
    players,
    holder: Math.floor(rng() * players.length),
    receiver: null,
    lastPasser: null,
    card: null,
    skipUsed: false,
    deck: newDeck(deckSize, rng),
    lap: 1,
    lapAttempts: 0,
    lapSize: players.length,
    last: null,
    winner: null,
  };
}

export const activePlayers = (s: GameState): Player[] => s.players.filter((p) => p.active);
export const playerName = (s: GameState, id: number | null): string =>
  id === null ? '' : (s.players[id]?.name ?? '');
export const sensitivity = (s: GameState): number => lapMultiplier(s.lap);

/** Weighted random choice of the next receiver. */
export function pickReceiver(s: GameState, rng: Rng): number {
  let eligible = activePlayers(s).filter((p) => p.id !== s.holder);
  const withoutPassBack = eligible.filter((p) => p.id !== s.lastPasser);
  if (withoutPassBack.length > 0) eligible = withoutPassBack;
  if (eligible.length === 0) throw new Error('No eligible receiver');

  const minTurns = Math.min(...eligible.map((p) => p.turns));
  const weights = eligible.map((p) => 1 / (1 + p.turns - minTurns));
  const total = weights.reduce((a, b) => a + b, 0);
  let r = rng() * total;
  for (let i = 0; i < eligible.length; i++) {
    r -= weights[i]!;
    if (r < 0) return eligible[i]!.id;
  }
  return eligible[eligible.length - 1]!.id;
}

/** Records one attempted pass and rolls the lap over when it is complete. */
function countAttempt(s: GameState): GameState {
  const attempts = s.lapAttempts + 1;
  if (attempts < s.lapSize) return { ...s, lapAttempts: attempts };
  return { ...s, lap: s.lap + 1, lapAttempts: 0, lapSize: activePlayers(s).length };
}

function withPlayer(s: GameState, id: number, change: Partial<Player>): Player[] {
  return s.players.map((p) => (p.id === id ? { ...p, ...change } : p));
}

export function step(s: GameState, a: Action, rng: Rng): GameState {
  switch (a.type) {
    case 'showInstruction': {
      if (s.phase !== 'ready') return s;
      const receiver = pickReceiver(s, rng);
      const { card, deck } = drawCard(s.deck, rng);
      return { ...s, phase: 'instruction', receiver, card, deck };
    }

    case 'skip': {
      if (s.phase !== 'instruction' || s.skipUsed) return s;
      const { card, deck } = drawCard(s.deck, rng);
      return { ...s, card, deck, skipUsed: true };
    }

    case 'go':
      return s.phase === 'instruction' ? { ...s, phase: 'passing' } : s;

    case 'cancel':
      // Page hidden mid-pass: back to the same receiver and instruction. Nobody is out.
      return s.phase === 'passing' ? { ...s, phase: 'instruction' } : s;

    case 'caught': {
      if (s.phase !== 'passing' || s.receiver === null || s.card === null) return s;
      const passer = s.holder;
      const players = withPlayer(s, passer, { turns: s.players[passer]!.turns + 1 });
      return countAttempt({
        ...s,
        players,
        phase: 'caught',
        last: { passer, receiver: s.receiver, card: s.card, result: 'caught' },
        holder: s.receiver,
        lastPasser: passer,
      });
    }

    case 'woke': {
      if (s.phase !== 'passing' || s.receiver === null || s.card === null) return s;
      const passer = s.holder;
      const players = withPlayer(s, passer, { turns: s.players[passer]!.turns + 1, active: false });
      const next: GameState = {
        ...s,
        players,
        phase: 'woke',
        last: { passer, receiver: s.receiver, card: s.card, result: a.reason },
        holder: s.receiver,
        lastPasser: null,
      };
      const remaining = activePlayers(next);
      if (remaining.length < 2) return { ...next, winner: remaining[0]?.id ?? s.receiver };
      return countAttempt(next);
    }

    case 'continue': {
      if (s.phase === 'caught') return { ...s, phase: 'ready', receiver: null, card: null, skipUsed: false };
      if (s.phase === 'woke') {
        if (s.winner !== null) return { ...s, phase: 'winner' };
        return { ...s, phase: 'ready', receiver: null, card: null, skipUsed: false };
      }
      return s;
    }
  }
}
