import { EdgeKind, type EdgeUses, type Walkthrough } from '@diffthread/core/types';
import { areInOldCode, codeKey, codeRefs, type CodeRef } from './code-refs.js';
import { spotsOf, type CodeSpot } from './code-spots.js';
import { lookupBy, uniqueBy } from './collections.js';
import { oldPathsIn } from './repo-files.js';
import type { ReviewStory } from './stories.js';

export interface LinkedCode {
  code: CodeRef;
  /** Each once. */
  kinds: EdgeKind[];
  /** Where it is used, in the code that uses it; empty when no place is known. */
  spots: CodeSpot[];
  /** Whether only the old code had it. */
  isOldUse: boolean;
}

/** Each other piece of code once: the changed ones in reading order, and then the rest as listed. */
export interface CodeUses {
  uses: LinkedCode[];
  usedBy: LinkedCode[];
}

interface Link {
  from: CodeRef;
  to: CodeRef;
  kind: EdgeKind;
  spots: CodeSpot[];
  isOldUse: boolean;
}

function linksOf(walkthrough: Walkthrough, stories: readonly ReviewStory[]): Link[] {
  const refTo = codeRefs(stories, walkthrough);
  const oldPathOf = oldPathsIn(walkthrough, stories);

  return walkthrough.edgeUses.flatMap(({ edge, uses }: EdgeUses) => {
    if (!edge.resolved) {
      return [];
    }

    const isOldUse = areInOldCode(uses);
    const ends = [edge.from, edge.to].map((symbol) => refTo(symbol, { isOldCode: isOldUse }));
    const [from, to] = uses.length === 0 ? ends.reverse() : ends;

    return from === undefined || to === undefined
      ? []
      : [{ from, to, kind: edge.kind, spots: spotsOf({ edge, uses }, oldPathOf), isOldUse }];
  });
}

export function codeUses(
  walkthrough: Walkthrough,
  stories: readonly ReviewStory[],
): (code: CodeRef) => CodeUses {
  const links = linksOf(walkthrough, stories);
  const pieces = stories.flatMap((story) => story.pieces);
  const readingOrder = new Map(pieces.map((piece, index) => [piece, index]));
  const orderOf = ({ piece }: CodeRef): number => (piece && readingOrder.get(piece)) ?? 0;

  const inOrder = (codes: readonly CodeRef[]): CodeRef[] => [
    ...codes
      .filter(({ piece }) => piece !== undefined)
      .sort((left, right) => orderOf(left) - orderOf(right)),
    ...codes.filter(({ piece }) => piece === undefined),
  ];

  const codeAt = (end: 'from' | 'to', found: readonly Link[]): LinkedCode[] => {
    const linksWith = lookupBy(found, (link) => codeKey(link[end]));
    const codes = uniqueBy(
      found.map((link) => link[end]),
      codeKey,
    );

    return inOrder(codes).map((code) => {
      const all = linksWith(codeKey(code));

      return {
        code,
        kinds: Object.values(EdgeKind).filter((kind) => all.some((link) => link.kind === kind)),
        spots: all.flatMap(({ spots }) => spots),
        isOldUse: all.every(({ isOldUse }) => isOldUse),
      };
    });
  };

  const linksFrom = lookupBy(links, ({ from }) => codeKey(from));
  const linksTo = lookupBy(links, ({ to }) => codeKey(to));

  return (code) => ({
    uses: codeAt('to', linksFrom(codeKey(code))),
    usedBy: codeAt('from', linksTo(codeKey(code))),
  });
}
