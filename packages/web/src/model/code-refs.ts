import {
  ChangeKind,
  symbolIdToKey,
  type ContextSymbol,
  type SymbolId,
} from '@diffthread/core/types';
import { lookupBy } from './collections.js';
import type { Place } from './places.js';
import type { Piece, ReviewStory } from './stories.js';

export interface CodeRef {
  symbol: SymbolId;
  place: Place;
  /** Only for changed code that a story shows. */
  piece?: Piece;
}

export type RefTo = (symbol: SymbolId, options?: { isOldCode: boolean }) => CodeRef;

/** The Walkthrough gives unchanged code its line; other code in no story is set aside, without one. */
export function isUnchanged({ piece, place }: CodeRef): boolean {
  return piece === undefined && place.line !== undefined;
}

const NEW_CODE = { isOldCode: false };

/**
 * Finds the code a `SymbolId` stands for. A name that was removed and added
 * again has two pieces: the added one, or the removed one for old code.
 */
export function codeRefs(
  stories: readonly ReviewStory[],
  unchanged: readonly ContextSymbol[],
): RefTo {
  const piecesOf = lookupBy(
    stories.flatMap((story) => story.pieces),
    ({ change }) => symbolIdToKey(change.symbol),
  );
  const lines = new Map(unchanged.map(({ symbol, line }) => [symbolIdToKey(symbol), line]));

  return (symbol, { isOldCode } = NEW_CODE) => {
    const key = symbolIdToKey(symbol);
    const found = piecesOf(key);
    const piece =
      found.find(({ change }) => (change.change === ChangeKind.removed) === isOldCode) ?? found[0];

    if (piece !== undefined) {
      return { symbol, place: piece.place, piece };
    }

    const line = lines.get(key);

    return {
      symbol,
      place: {
        filePath: symbol.filePath,
        ...(line === undefined ? {} : { line }),
        isOldCode: false,
      },
    };
  };
}
