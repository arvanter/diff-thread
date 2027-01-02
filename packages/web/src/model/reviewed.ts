import type { CodeRef } from './code-refs.js';
import type { PlacedCode } from './placed-code.js';
import type { Review } from './review.js';
import type { Piece } from './stories.js';

export type Reviewed = ReadonlySet<Piece>;

export interface ReviewedCount {
  count: number;
  all: number;
}

export const NOTHING_REVIEWED: Reviewed = new Set();

export function toggleReviewed(reviewed: Reviewed, piece: Piece): Reviewed {
  const changed = new Set(reviewed);

  if (!changed.delete(piece)) {
    changed.add(piece);
  }

  return changed;
}

export function markReviewed(reviewed: Reviewed, piece: Piece): Reviewed {
  return new Set([...reviewed, piece]);
}

/** Marks them all while any is not marked, and else takes all their marks away. */
export function toggleAll(reviewed: Reviewed, pieces: readonly Piece[]): Reviewed {
  return pieces.every((piece) => reviewed.has(piece))
    ? new Set([...reviewed].filter((piece) => !pieces.includes(piece)))
    : new Set([...reviewed, ...pieces]);
}

/** Those of changed and removed code. Only that can be marked. */
export function getChangedCards(cards: readonly PlacedCode[]): PlacedCode[] {
  return cards.filter(({ node }) => node.code.piece !== undefined);
}

export function getChangedPieces(cards: readonly PlacedCode[]): Piece[] {
  return cards.flatMap(({ node }) => node.code.piece ?? []);
}

/** Never for code without a piece, such as unchanged code. */
export function isReviewed({ piece }: CodeRef, reviewed: Reviewed): boolean {
  return piece !== undefined && reviewed.has(piece);
}

export function countReviewed(pieces: readonly Piece[], reviewed: Reviewed): ReviewedCount {
  return { count: pieces.filter((piece) => reviewed.has(piece)).length, all: pieces.length };
}

export function countInChange(
  { pieceCount }: Pick<Review, 'pieceCount'>,
  reviewed: Reviewed,
): ReviewedCount {
  return { count: reviewed.size, all: pieceCount };
}

export function countLeft(review: Pick<Review, 'pieceCount'>, reviewed: Reviewed): number {
  const { count, all } = countInChange(review, reviewed);

  return all - count;
}
