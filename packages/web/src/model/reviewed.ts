import type { CodeRef } from './code-refs.js';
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
