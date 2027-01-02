import { codeKey, type CodeRef } from '../model/code-refs.js';
import { findFirstLeft, findNextLeft } from '../model/next-card.js';
import { PickedKind, type Picked } from '../model/paths.js';
import type { PlacedCode } from '../model/placed-code.js';
import type { Review } from '../model/review.js';
import { markReviewed, type Reviewed } from '../model/reviewed.js';
import type { Piece } from '../model/stories.js';
import { openStep, type PanelState } from './panel-state.js';

type Cards = Pick<Review, 'cards'>;

/** Where the reviewer is in the change. */
export interface Whereabouts {
  /** Undefined when nothing on the map or beside it says so. */
  from?: PlacedCode;
  /** What is picked without one card that stands for it. */
  startIn?: readonly PlacedCode[];
  /** What is read there, unless that is unchanged code, a link or a circle. */
  toMark?: Piece;
  /** Whether there is nothing to go on from, so that the reviewer starts. */
  isAtStart: boolean;
}

function findCard({ cards }: Cards, code: CodeRef): PlacedCode | undefined {
  const key = codeKey(code);

  return cards.find(({ node }) => codeKey(node.code) === key);
}

function createWhereabouts(from: PlacedCode | undefined, toMark: Piece | undefined): Whereabouts {
  return {
    ...(from === undefined ? {} : { from }),
    ...(toMark === undefined ? {} : { toMark }),
    isAtStart: false,
  };
}

/** For code without a card it is the last changed code that was open. */
function locateAtOpenCode(review: Cards, panel: PanelState): Whereabouts | undefined {
  const step = openStep(panel);

  if (step === undefined) {
    return undefined;
  }

  const { code, link, circle } = step;
  const { lastPiece } = panel;
  const from =
    findCard(review, code) ??
    review.cards.find(({ node }) => lastPiece !== undefined && node.code.piece === lastPiece);

  return createWhereabouts(
    from,
    link === undefined && circle === undefined ? code.piece : undefined,
  );
}

function locateAtPick(review: Cards, picked: Picked | undefined): Whereabouts {
  if (picked?.kind === PickedKind.file) {
    return { startIn: picked.file.cards, isAtStart: true };
  }

  const card = picked?.kind === PickedKind.code ? findCard(review, picked.code) : undefined;

  return card === undefined ? { isAtStart: true } : createWhereabouts(card, card.node.code.piece);
}

/** The box that is picked counts before the code that is open, and that before the card that is picked. */
export function locateReviewer(
  review: Cards,
  picked: Picked | undefined,
  panel: PanelState,
): Whereabouts {
  return picked?.kind === PickedKind.group
    ? { startIn: picked.group.cards, isAtStart: true }
    : (locateAtOpenCode(review, panel) ?? locateAtPick(review, picked));
}

/** Undefined once all are marked. What is read here counts as marked. */
export function findNextToRead(
  { cards }: Cards,
  { from, startIn, toMark }: Whereabouts,
  reviewed: Reviewed,
): PlacedCode | undefined {
  const marked = toMark === undefined ? reviewed : markReviewed(reviewed, toMark);

  return from === undefined
    ? findFirstLeft(cards, startIn, marked)
    : findNextLeft(cards, from, marked);
}
