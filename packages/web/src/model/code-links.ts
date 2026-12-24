import type { EdgeKind, Walkthrough } from '@diffthread/core/types';
import { areInOldCode, codeRefs, isOldUse, type CodeRef } from './code-refs.js';
import { spotsOf, type CodeSpot } from './code-spots.js';
import { oldPathsIn } from './repo-files.js';
import type { ReviewStory } from './stories.js';

/** One way in which one piece of code uses another. */
export interface CodeLink {
  from: CodeRef;
  to: CodeRef;
  kind: EdgeKind;
  /** Where in `from` it is; empty when no place is known. */
  spots: CodeSpot[];
  /** Whether only the old code had it. */
  isOldUse: boolean;
}

/** In the order of the Walkthrough, without the gaps. */
export function codeLinks(walkthrough: Walkthrough, stories: readonly ReviewStory[]): CodeLink[] {
  const refTo = codeRefs(stories, walkthrough);
  const oldPathOf = oldPathsIn(walkthrough, stories);

  return walkthrough.edgeUses.flatMap(({ edge, uses }) => {
    if (!edge.resolved) {
      return [];
    }

    const side = { isOldCode: areInOldCode(uses) };
    const [start, end] = [refTo(edge.from, side), refTo(edge.to, side)];
    const [from, to] = uses.length === 0 ? [end, start] : [start, end];

    return [
      {
        from,
        to,
        kind: edge.kind,
        spots: spotsOf({ edge, uses }, oldPathOf),
        isOldUse: isOldUse([from, to], uses),
      },
    ];
  });
}
