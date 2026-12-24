import { EdgeKind } from '@diffthread/core/types';
import type { CodeLink } from './code-links.js';
import { codeKey, type CodeRef } from './code-refs.js';
import type { CodeSpot } from './code-spots.js';
import { lookupBy, uniqueBy } from './collections.js';
import type { LinkEnd } from './followed-code.js';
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

export function codeUses(
  links: readonly CodeLink[],
  stories: readonly ReviewStory[],
): (code: CodeRef) => CodeUses {
  const pieces = stories.flatMap((story) => story.pieces);
  const readingOrder = new Map(pieces.map((piece, index) => [piece, index]));
  const orderOf = ({ piece }: CodeRef): number => (piece && readingOrder.get(piece)) ?? 0;

  const inOrder = (codes: readonly CodeRef[]): CodeRef[] => [
    ...codes
      .filter(({ piece }) => piece !== undefined)
      .sort((left, right) => orderOf(left) - orderOf(right)),
    ...codes.filter(({ piece }) => piece === undefined),
  ];

  const codeAt = (end: LinkEnd, found: readonly CodeLink[]): LinkedCode[] => {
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
