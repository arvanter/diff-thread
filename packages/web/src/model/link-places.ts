import { EdgeKind } from '@diffthread/core/types';
import type { CodeLink } from './code-links.js';
import type { CodeSpot } from './code-spots.js';
import { lookupBy, uniqueBy } from './collections.js';

/** A place where one piece of code uses another. */
export interface LinkPlace {
  spot: CodeSpot;
  /** Each way in which it is used there, once. */
  kinds: EdgeKind[];
}

function placeKey({ side, filePath, start, end, isExact }: CodeSpot): string {
  return JSON.stringify([side, filePath, start.line, start.column, end.line, end.column, isExact]);
}

export function placesOf(links: readonly Pick<CodeLink, 'kind' | 'spots'>[]): LinkPlace[] {
  const found = links.flatMap(({ kind, spots }) => spots.map((spot) => ({ spot, kind })));
  const foundAt = lookupBy(found, ({ spot }) => placeKey(spot));

  return uniqueBy(found, ({ spot }) => placeKey(spot)).map(({ spot }) => {
    const here = foundAt(placeKey(spot));

    return {
      spot,
      kinds: Object.values(EdgeKind).filter((kind) => here.some((use) => use.kind === kind)),
    };
  });
}
