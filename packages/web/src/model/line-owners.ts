import type { DiffHunk, ReviewPackage } from '@diffthread/core/types';
import type { CodeRow } from './code-rows.js';
import type { Review } from './review.js';
import { groupOfRest, type SetAsideKind } from './set-aside.js';
import type { Piece } from './stories.js';
import type { UnplacedChange } from './unplaced-change.js';

/** Whose a changed line is: a piece's, a set-aside group's, or a change's that fits nowhere. */
export type LineOwner = Piece | SetAsideKind | UnplacedChange;

export interface OwnedHunk {
  hunk: DiffHunk;
  owner: LineOwner;
}

/** The rows with a changed line of this owner. */
export function rowsOwnedBy(owner: LineOwner, rows: readonly CodeRow[]): number[] {
  return rows.flatMap((row, index) => (row.owner === owner ? [index] : []));
}

/** A set-aside diff is a file's whole diff, so it comes after the hunks whose lines it repeats. */
export function ownedHunks(
  { walkthrough, setAside }: ReviewPackage,
  { stories, unplaced }: Pick<Review, 'stories' | 'unplaced'>,
): OwnedHunk[] {
  const groupOf = groupOfRest(walkthrough);
  const ownedBy = (owner: LineOwner, hunks: readonly DiffHunk[] = []): OwnedHunk[] =>
    hunks.map((hunk) => ({ hunk, owner }));

  return [
    ...stories
      .flatMap(({ pieces }) => pieces)
      .flatMap((piece) => ownedBy(piece, piece.change.hunks)),
    ...walkthrough.mechanicalChanges.flatMap(({ reason, hunks }) => ownedBy(reason, hunks)),
    ...unplaced.flatMap((entry) => ownedBy(entry, entry.change.hunks)),
    ...setAside.flatMap((file) => ('hunks' in file ? ownedBy(groupOf(file), file.hunks) : [])),
  ];
}
