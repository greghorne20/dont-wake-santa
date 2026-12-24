import { describe, expect, it } from 'vitest';
import { activePlayers, type Action, canStart, cleanNames, type GameState, newGame, pickReceiver, step } from './game';
import { drawCard, INSTRUCTIONS, newDeck } from './instructions';

function mulberry32(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const NAMES = ['Grandma', 'Ava', 'Ben', 'Cleo', 'Dad'];

function apply(s: GameState, rng: () => number, ...actions: Action[]): GameState {
  return actions.reduce((st, a) => step(st, a, rng), s);
}

/** One full pass: show instruction, go, then the outcome, then continue. */
function pass(s: GameState, rng: () => number, outcome: 'caught' | 'woke'): GameState {
  const a: Action = outcome === 'caught' ? { type: 'caught' } : { type: 'woke', reason: 'meter' };
  return apply(s, rng, { type: 'showInstruction' }, { type: 'go' }, a, { type: 'continue' });
}

describe('names', () => {
  it('trims, dedupes case-insensitively and caps at 12', () => {
    expect(cleanNames([' Ava ', 'ava', '', 'Ben  Smith', '  '])).toEqual(['Ava', 'Ben Smith']);
    expect(cleanNames(Array.from({ length: 20 }, (_, i) => `P${i}`))).toHaveLength(12);
  });
  it('needs two unique names', () => {
    expect(canStart(['Ava', 'ava'])).toBe(false);
    expect(canStart(['Ava', 'Ben'])).toBe(true);
  });
});

describe('newGame', () => {
  it('starts with a random holder', () => {
    const holders = new Set<number>();
    const rng = mulberry32(3);
    for (let i = 0; i < 50; i++) holders.add(newGame(NAMES, rng).holder);
    expect(holders.size).toBe(NAMES.length);
  });
});

describe('pickReceiver', () => {
  it('never picks the holder', () => {
    const rng = mulberry32(1);
    for (let i = 0; i < 500; i++) {
      const s = newGame(NAMES, rng);
      expect(pickReceiver(s, rng)).not.toBe(s.holder);
    }
  });

  it('never passes straight back with three or more players', () => {
    const rng = mulberry32(2);
    let s = newGame(['A', 'B', 'C'], rng);
    for (let i = 0; i < 300; i++) {
      const from = s.holder;
      s = pass(s, rng, 'caught');
      s = step(s, { type: 'showInstruction' }, rng);
      expect(s.receiver).not.toBe(from);
      s = apply(s, rng, { type: 'go' }, { type: 'caught' }, { type: 'continue' });
    }
  });

  it('allows pass-back with two players', () => {
    const rng = mulberry32(4);
    let s = newGame(['A', 'B'], rng);
    const first = s.holder;
    s = pass(s, rng, 'caught');
    s = step(s, { type: 'showInstruction' }, rng);
    expect(s.receiver).toBe(first);
  });

  it('favours players with fewer turns', () => {
    const rng = mulberry32(5);
    const base = newGame(['A', 'B', 'C'], rng);
    const s: GameState = {
      ...base,
      holder: 0,
      lastPasser: null,
      players: base.players.map((p) => ({ ...p, turns: p.id === 1 ? 3 : 0 })),
    };
    const counts = [0, 0, 0];
    for (let i = 0; i < 4000; i++) counts[pickReceiver(s, rng)]!++;
    // weights: B = 1/4, C = 1 -> B about 20%
    expect(counts[0]).toBe(0);
    expect(counts[1]! / 4000).toBeGreaterThan(0.15);
    expect(counts[1]! / 4000).toBeLessThan(0.25);
  });
});

describe('passes', () => {
  it('caught makes the receiver the holder', () => {
    const rng = mulberry32(6);
    let s = apply(newGame(NAMES, rng), rng, { type: 'showInstruction' }, { type: 'go' });
    const { holder, receiver } = s;
    s = step(s, { type: 'caught' }, rng);
    expect(s.phase).toBe('caught');
    expect(s.holder).toBe(receiver);
    expect(s.lastPasser).toBe(holder);
    expect(s.players[holder]!.turns).toBe(1);
    expect(step(s, { type: 'continue' }, rng).phase).toBe('ready');
  });

  it('after a wake the passer is out and the receiver takes over', () => {
    const rng = mulberry32(7);
    let s = apply(newGame(NAMES, rng), rng, { type: 'showInstruction' }, { type: 'go' });
    const { holder, receiver } = s;
    s = step(s, { type: 'woke', reason: 'timeout' }, rng);
    expect(s.phase).toBe('woke');
    expect(s.players[holder]!.active).toBe(false);
    expect(s.holder).toBe(receiver);
    expect(s.last).toMatchObject({ passer: holder, receiver, result: 'timeout' });
    s = step(s, { type: 'continue' }, rng);
    expect(s.phase).toBe('ready');
    s = step(s, { type: 'showInstruction' }, rng);
    expect(s.receiver).not.toBe(holder);
  });

  it('the last player standing wins', () => {
    const rng = mulberry32(8);
    let s = newGame(NAMES, rng);
    for (let i = 0; i < NAMES.length - 1; i++) {
      expect(s.phase).toBe('ready');
      s = pass(s, rng, 'woke');
    }
    expect(s.phase).toBe('winner');
    expect(activePlayers(s)).toHaveLength(1);
    expect(s.winner).toBe(activePlayers(s)[0]!.id);
  });

  it('with two players a wake ends the game in favour of the receiver', () => {
    const rng = mulberry32(9);
    let s = apply(newGame(['A', 'B'], rng), rng, { type: 'showInstruction' }, { type: 'go' });
    const receiver = s.receiver;
    s = apply(s, rng, { type: 'woke', reason: 'meter' }, { type: 'continue' });
    expect(s.phase).toBe('winner');
    expect(s.winner).toBe(receiver);
  });

  it('a hidden page eliminates nobody and keeps receiver and instruction', () => {
    const rng = mulberry32(10);
    let s = apply(newGame(NAMES, rng), rng, { type: 'showInstruction' }, { type: 'go' });
    const before = s;
    s = step(s, { type: 'cancel' }, rng);
    expect(s.phase).toBe('instruction');
    expect(s.receiver).toBe(before.receiver);
    expect(s.card).toBe(before.card);
    expect(s.holder).toBe(before.holder);
    expect(activePlayers(s)).toHaveLength(NAMES.length);
    expect(s.lapAttempts).toBe(before.lapAttempts);
    expect(s.players.every((p) => p.turns === 0)).toBe(true);
  });

  it('one skip per turn, reset next turn', () => {
    const rng = mulberry32(11);
    let s = apply(newGame(NAMES, rng), rng, { type: 'showInstruction' });
    const c1 = s.card;
    s = step(s, { type: 'skip' }, rng);
    expect(s.card).not.toBe(c1);
    expect(s.skipUsed).toBe(true);
    const c2 = s.card;
    s = step(s, { type: 'skip' }, rng);
    expect(s.card).toBe(c2);
    s = apply(s, rng, { type: 'go' }, { type: 'caught' }, { type: 'continue' });
    expect(s.skipUsed).toBe(false);
  });

  it('ignores actions in the wrong phase', () => {
    const rng = mulberry32(12);
    const s = newGame(NAMES, rng);
    for (const a of [{ type: 'go' }, { type: 'caught' }, { type: 'skip' }, { type: 'continue' }] as Action[]) {
      expect(step(s, a, rng)).toBe(s);
    }
  });
});

describe('laps', () => {
  it('a lap ends after as many attempts as players active at its start', () => {
    const rng = mulberry32(13);
    let s = newGame(['A', 'B', 'C', 'D'], rng);
    for (let i = 0; i < 3; i++) s = pass(s, rng, 'caught');
    expect(s.lap).toBe(1);
    s = pass(s, rng, 'caught');
    expect(s.lap).toBe(2);
    expect(s.lapSize).toBe(4);
  });

  it('lap counting survives eliminations', () => {
    const rng = mulberry32(14);
    let s = newGame(['A', 'B', 'C', 'D', 'E'], rng);
    // Lap 1 has 5 attempts, even though two players are knocked out during it.
    s = pass(s, rng, 'woke');
    s = pass(s, rng, 'caught');
    s = pass(s, rng, 'woke');
    s = pass(s, rng, 'caught');
    expect(s.lap).toBe(1);
    s = pass(s, rng, 'caught');
    expect(s.lap).toBe(2);
    // Lap 2 started with 3 active players.
    expect(s.lapSize).toBe(3);
    s = pass(s, rng, 'caught');
    s = pass(s, rng, 'caught');
    expect(s.lap).toBe(2);
    s = pass(s, rng, 'caught');
    expect(s.lap).toBe(3);
  });

  it('cancelled passes do not count', () => {
    const rng = mulberry32(15);
    let s = newGame(['A', 'B'], rng);
    s = apply(s, rng, { type: 'showInstruction' }, { type: 'go' }, { type: 'cancel' }, { type: 'go' }, { type: 'cancel' });
    expect(s.lapAttempts).toBe(0);
  });
});

describe('deck', () => {
  it('uses every card before repeating', () => {
    const rng = mulberry32(16);
    let deck = newDeck(INSTRUCTIONS.length, rng);
    const seen = new Set<number>();
    for (let i = 0; i < INSTRUCTIONS.length; i++) {
      const r = drawCard(deck, rng);
      seen.add(r.card);
      deck = r.deck;
    }
    expect(seen.size).toBe(INSTRUCTIONS.length);
  });

  it('does not repeat a card across the reshuffle', () => {
    const rng = mulberry32(17);
    for (let trial = 0; trial < 200; trial++) {
      let deck = newDeck(5, rng);
      let prev = -1;
      for (let i = 0; i < 15; i++) {
        const r = drawCard(deck, rng);
        expect(r.card).not.toBe(prev);
        prev = r.card;
        deck = r.deck;
      }
    }
  });
});
