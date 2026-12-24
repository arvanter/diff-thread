import { EdgeKind, symbolIdToKey, type Edge, type Walkthrough } from '@diffthread/core/types';
import type { CodeRef } from './code-refs.js';
import { lookupBy } from './collections.js';

export const LINK_ENDS = ['from', 'to'] as const;

export type LinkEnd = (typeof LINK_ENDS)[number];

/** Whether the analysis went on from code to all that it uses (`to`), or to all that uses it (`from`). */
export type IsFollowed = (code: CodeRef, end: LinkEnd) => boolean;

type ResolvedEdge = Extract<Edge, { resolved: true }>;

const DISTANCES = { from: 'incomingDistance', to: 'outgoingDistance' } as const;

export function otherEnd(end: LinkEnd): LinkEnd {
  return end === 'to' ? 'from' : 'to';
}

/** It goes on from changed code, and from unchanged code whose first use was not only as a type. */
export function followedCode({
  context,
  edgeUses,
}: Pick<Walkthrough, 'context' | 'edgeUses'>): IsFollowed {
  const unchanged = new Map(context.symbols.map((found) => [symbolIdToKey(found.symbol), found]));
  const edges = edgeUses.flatMap(({ edge }): ResolvedEdge[] => (edge.resolved ? [edge] : []));
  const edgesAt = {
    from: lookupBy(edges, ({ from }) => symbolIdToKey(from)),
    to: lookupBy(edges, ({ to }) => symbolIdToKey(to)),
  };

  const distanceOf = (key: string, end: LinkEnd): number | undefined => {
    const found = unchanged.get(key);

    return found === undefined ? 0 : found[DISTANCES[end]];
  };

  const isFollowed = (key: string, end: LinkEnd): boolean => {
    const distance = distanceOf(key, end);

    if (distance === undefined || distance === 0) {
      return distance === 0;
    }

    return edgesAt[end](key).some((edge) => {
      const before = symbolIdToKey(edge[otherEnd(end)]);

      return (
        edge.kind !== EdgeKind.typeUsage &&
        distanceOf(before, end) === distance - 1 &&
        isFollowed(before, end)
      );
    });
  };

  return ({ symbol }, end) => isFollowed(symbolIdToKey(symbol), end);
}
