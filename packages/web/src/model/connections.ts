import { Side, symbolIdToKey } from '@diffthread/core/types';
import type { CodeLink } from './code-links.js';
import { isRemoved, type CodeRef } from './code-refs.js';
import { compareSpots, isInFile } from './code-spots.js';
import { compareTexts, lookupBy, uniqueBy } from './collections.js';
import { placesOf, type LinkPlace } from './link-places.js';

/** All the ways in which one piece of code uses another. */
export interface Connection {
  from: CodeRef;
  to: CodeRef;
  /** In the order they are read in `from`; empty when none is known. */
  places: LinkPlace[];
  /** Whether only the old code had it. */
  isOldUse: boolean;
}

type Ends = Pick<Connection, 'from' | 'to'>;

/** The same for every reference to the same two pieces of code. */
export function connectionKey({ from, to }: Ends): string {
  return JSON.stringify(
    [from, to].map((code) => [
      symbolIdToKey(code.symbol),
      code.piece !== undefined && isRemoved(code),
    ]),
  );
}

function comparePlaces({ symbol, piece }: CodeRef): (left: LinkPlace, right: LinkPlace) => number {
  const { oldFilePath } = piece?.change ?? {};
  const ownFile = { ...symbol, ...(oldFilePath === undefined ? {} : { oldFilePath }) };

  return ({ spot: left }, { spot: right }) =>
    Number(left.side === Side.base) - Number(right.side === Side.base) ||
    Number(isInFile(right, ownFile)) - Number(isInFile(left, ownFile)) ||
    compareTexts(left.filePath, right.filePath) ||
    compareSpots(left, right);
}

/** Each two pieces of code once in each direction, in the order of the Walkthrough. */
export function connectionsOf(links: readonly CodeLink[]): Connection[] {
  const linksOf = lookupBy(links, connectionKey);

  return uniqueBy(links, connectionKey).map(({ from, to }) => {
    const all = linksOf(connectionKey({ from, to }));

    return {
      from,
      to,
      places: placesOf(all).sort(comparePlaces(from)),
      isOldUse: all.every(({ isOldUse }) => isOldUse),
    };
  });
}
