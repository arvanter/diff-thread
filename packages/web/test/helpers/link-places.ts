import { EdgeKind, Side } from '@diffthread/core/types';
import type { CodeSpot } from '../../src/model/code-spots.js';
import type { Connection } from '../../src/model/connections.js';
import type { LinkPlace } from '../../src/model/link-places.js';
import { symbolAt } from './review-package.js';

type Position = readonly [line: number, column: number];

/** In `src/pay.ts`, from one position up to another. */
export function placeAt(
  [line, column]: Position,
  [endLine, end]: Position,
  rest: Partial<CodeSpot> & { kinds?: EdgeKind[] } = {},
): LinkPlace {
  const { kinds = [EdgeKind.call], ...spot } = rest;

  return {
    spot: {
      side: Side.head,
      filePath: 'src/pay.ts',
      start: { line, column },
      end: { line: endLine, column: end },
      isExact: true,
      ...spot,
    },
    kinds,
  };
}

/** `pay` uses `send` at these places. */
export function linkAt(...places: LinkPlace[]): Connection {
  const [from, to] = ['pay', 'send'].map((name) => {
    const symbol = symbolAt(`src/${name}.ts`, name);

    return { symbol, place: { filePath: symbol.filePath, isOldCode: false } };
  });

  if (from === undefined || to === undefined) {
    throw new Error('A link has two ends.');
  }

  return { from, to, places, isOldUse: places.every(({ spot }) => spot.side === Side.base) };
}
