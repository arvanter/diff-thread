import { itemAfter } from './collections.js';
import type { PlacedCode } from './placed-code.js';
import type { Reviewed } from './reviewed.js';
import type { Turn } from './turn.js';

function isLeft({ node }: PlacedCode, reviewed: Reviewed): boolean {
  const { piece } = node.code;

  return piece !== undefined && !reviewed.has(piece);
}

/** Marked and unchanged ones too, and round at both ends. The first one without a card to go on from. */
export function findCardBeside(
  cards: readonly PlacedCode[],
  from: PlacedCode | undefined,
  turn: Turn,
): PlacedCode | undefined {
  return from === undefined ? cards[0] : itemAfter(cards, cards.indexOf(from), turn);
}

/** The next one that isn't marked, on from the start after the last. The card itself comes last. */
export function findNextLeft(
  cards: readonly PlacedCode[],
  from: PlacedCode,
  reviewed: Reviewed,
): PlacedCode | undefined {
  const after = cards.indexOf(from) + 1;

  return [...cards.slice(after), ...cards.slice(0, after)].find((card) => isLeft(card, reviewed));
}

/** The first one that isn't marked, of what is picked while that has one. */
export function findFirstLeft(
  cards: readonly PlacedCode[],
  picked: readonly PlacedCode[] | undefined,
  reviewed: Reviewed,
): PlacedCode | undefined {
  return [...(picked ?? []), ...cards].find((card) => isLeft(card, reviewed));
}
