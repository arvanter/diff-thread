import type { Edge, EdgeKind, UnresolvedReason, Walkthrough } from '@diffthread/core/types';
import { areInOldCode, codeRefs, type CodeRef } from './code-refs.js';
import { linesOfSpots, spotsOf, type CodeSpot, type SpotLines } from './code-spots.js';
import { uniqueBy } from './collections.js';
import { oldPathsIn } from './repo-files.js';
import type { ReviewStory } from './stories.js';

export interface Gap {
  text: string;
  kind: EdgeKind;
  code: CodeRef;
  places: SpotLines[];
  /** Where it is in the code, use by use. */
  spots: CodeSpot[];
}

export interface GapGroup {
  reason: UnresolvedReason;
  gaps: Gap[];
}

type UnresolvedEdge = Extract<Edge, { resolved: false }>;

export function gapGroups(walkthrough: Walkthrough, stories: readonly ReviewStory[]): GapGroup[] {
  const refTo = codeRefs(stories, walkthrough);
  const oldPathOf = oldPathsIn(walkthrough, stories);

  const gapOf = ({ from, kind, toHint }: UnresolvedEdge, spots: CodeSpot[]): Gap => ({
    text: toHint,
    kind,
    code: refTo(from, { isOldCode: areInOldCode(spots) }),
    places: linesOfSpots(spots),
    spots,
  });

  const found = walkthrough.edgeUses.flatMap(({ edge, uses }) =>
    edge.resolved
      ? []
      : [{ reason: edge.reason, gap: gapOf(edge, spotsOf({ edge, uses }, oldPathOf)) }],
  );

  return uniqueBy(found, ({ reason }) => reason).map(({ reason }) => ({
    reason,
    gaps: found.filter((entry) => entry.reason === reason).map(({ gap }) => gap),
  }));
}

export function countGaps(groups: readonly GapGroup[]): number {
  return groups.reduce((sum, { gaps }) => sum + gaps.length, 0);
}
