/**
 * The instruction deck. Every card must be safe for children and grandparents:
 * no throwing, running, climbing, or putting the phone near mouths, food or drinks.
 */
export const INSTRUCTIONS: readonly string[] = [
  'Pass Santa using only your elbows.',
  'Pass him under one of your legs.',
  'Pass him behind your back.',
  'Pass him with your eyes closed.',
  'Pass him while humming “Jingle Bells.”',
  'Pass him in super slow motion.',
  'Pass him using only your pinkies.',
  'Pass him balanced on one flat palm.',
  'Pass him balanced on the back of your hand.',
  'Pass him while walking like a penguin.',
  'Pass him while standing on one foot, or with one foot lifted if seated.',
  'Whisper him a bedtime story during the pass.',
  'Pass him like he’s a very full bowl of soup.',
  'Pass him like he smells terrible.',
  'Pass him while making your best reindeer face.',
  'Spin around once, slowly, and then pass him.',
  'Pass him with your wrists pressed together.',
  'Pass him while wiggling your hips.',
  'Pass him while keeping eye contact and not smiling.',
  'Pass him like a waiter serving a fancy dinner.',
  'Introduce him to the receiver as your new boss.',
  'Pass him while moving like a robot.',
  'Rock him like a baby three times, then pass him.',
  'Pass him while counting backward from ten.',
];

export type Rng = () => number;

/** A shuffled order of card indices and the position of the next card. */
export interface Deck {
  order: number[];
  pos: number;
}

export function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

export function newDeck(size: number, rng: Rng): Deck {
  return { order: shuffle([...Array(size).keys()], rng), pos: 0 };
}

/**
 * Draws the next card. Every card is used before any repeats; when the deck runs out it
 * is reshuffled, avoiding the card just drawn as the first of the new round.
 */
export function drawCard(deck: Deck, rng: Rng): { card: number; deck: Deck } {
  if (deck.pos < deck.order.length) {
    return { card: deck.order[deck.pos]!, deck: { order: deck.order, pos: deck.pos + 1 } };
  }
  const last = deck.order[deck.order.length - 1];
  const order = shuffle(deck.order, rng);
  if (order.length > 1 && order[0] === last) [order[0], order[1]] = [order[1]!, order[0]!];
  return { card: order[0]!, deck: { order, pos: 1 } };
}
