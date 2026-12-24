import {
  ChangeKind,
  MechanicalReason,
  Side,
  symbolIdToKey,
  type EdgeUse,
  type MechanicalChange,
  type SymbolId,
  type Walkthrough,
} from '@diffthread/core/types';
import { lookupBy } from './collections.js';
import type { Place } from './places.js';
import { fileKey } from './repo-files.js';
import type { Piece, ReviewStory } from './stories.js';

export type SetAsideCode = typeof MechanicalReason.generated | typeof MechanicalReason.config;

export interface CodeRef {
  symbol: SymbolId;
  place: Place;
  /** Only for changed code that a story shows. */
  piece?: Piece;
  /** Only for code whose file changed and is set aside as a whole, so that no story shows it. */
  setAside?: SetAsideCode;
}

export type RefTo = (symbol: SymbolId, options?: { isOldCode: boolean }) => CodeRef;

/** The Walkthrough gives the line of the code around the change, and of no other code. */
export function isUnchanged({ piece, place, setAside }: CodeRef): boolean {
  return piece === undefined && setAside === undefined && place.line !== undefined;
}

export function isRemoved({ piece }: CodeRef): boolean {
  return piece?.change.change === ChangeKind.removed;
}

/** The same for every reference to one piece, or to one name that has no piece. */
export function codeKey({ symbol, piece }: CodeRef): Piece | string {
  return piece ?? symbolIdToKey(symbol);
}

export function areInOldCode(uses: readonly EdgeUse[]): boolean {
  return uses.some(({ side }) => side === Side.base);
}

const NEW_CODE = { isOldCode: false };

function setAsideCode(changes: readonly MechanicalChange[]): ReadonlyMap<string, SetAsideCode> {
  return new Map(
    changes.flatMap(({ reason, repoId, filePath }) =>
      reason === MechanicalReason.generated || reason === MechanicalReason.config
        ? [[fileKey({ repoId, filePath }), reason]]
        : [],
    ),
  );
}

/**
 * Finds the code a `SymbolId` stands for. A name that was removed and added
 * again has two pieces: the added one, or the removed one for old code.
 */
export function codeRefs(
  stories: readonly ReviewStory[],
  { context, mechanicalChanges }: Walkthrough,
): RefTo {
  const piecesOf = lookupBy(
    stories.flatMap((story) => story.pieces),
    ({ change }) => symbolIdToKey(change.symbol),
  );
  const lines = new Map(context.symbols.map(({ symbol, line }) => [symbolIdToKey(symbol), line]));
  const setAsideIn = setAsideCode(mechanicalChanges);

  return (symbol, { isOldCode } = NEW_CODE) => {
    const key = symbolIdToKey(symbol);
    const found = piecesOf(key);
    const piece =
      found.find(({ change }) => (change.change === ChangeKind.removed) === isOldCode) ?? found[0];

    if (piece !== undefined) {
      return { symbol, place: piece.place, piece };
    }

    const line = lines.get(key);
    const setAside = setAsideIn.get(fileKey(symbol));

    return {
      symbol,
      place: {
        filePath: symbol.filePath,
        ...(line === undefined ? {} : { line }),
        isOldCode: false,
      },
      ...(setAside === undefined ? {} : { setAside }),
    };
  };
}
