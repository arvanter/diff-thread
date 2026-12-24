import { EdgeKind, Side } from '@diffthread/core/types';
import type { CodeRef } from './code-refs.js';
import type { Connection } from './connections.js';
import type { LinkPlace } from './link-places.js';

/** One piece of code of a circle, and the next one, which it uses. */
export interface CircleStep {
  from: CodeRef;
  to: CodeRef;
  link?: Connection;
  /** The first place in the new code that makes this step; absent when none is known. */
  place?: LinkPlace;
  /** How many other places the link has. */
  others: number;
}

/** A use as a type alone makes no circle, and neither does the old code. */
function makesCircle({ spot, kinds }: LinkPlace): boolean {
  return spot.side === Side.head && kinds.some((kind) => kind !== EdgeKind.typeUsage);
}

export function circleSteps(
  circle: readonly CodeRef[],
  linkOf: (from: CodeRef, to: CodeRef) => Connection | undefined,
): CircleStep[] {
  return circle.slice(1).flatMap((to, index) => {
    const from = circle[index];

    if (from === undefined) {
      return [];
    }

    const link = linkOf(from, to);
    const places = link?.places ?? [];
    const place = places.find(makesCircle);

    return [
      {
        from,
        to,
        ...(link === undefined ? {} : { link }),
        ...(place === undefined ? {} : { place }),
        others: Math.max(places.length - 1, 0),
      },
    ];
  });
}
