import {
  Side,
  type Edge,
  type EdgeKind,
  type EdgeUse,
  type UnresolvedReason,
  type Walkthrough,
} from '@diffthread/core/types';
import { codeRefs, type CodeRef } from './code-refs.js';
import { uniqueBy } from './collections.js';
import { oldPathsIn } from './repo-files.js';
import type { ReviewStory } from './stories.js';

export interface GapPlace {
  filePath: string;
  lines: number[];
  isOldCode: boolean;
  isPartlyUnknown: boolean;
}

export interface Gap {
  text: string;
  kind: EdgeKind;
  code: CodeRef;
  places: GapPlace[];
}

export interface GapGroup {
  reason: UnresolvedReason;
  gaps: Gap[];
}

type UnresolvedEdge = Extract<Edge, { resolved: false }>;

function placesOf(uses: readonly EdgeUse[], fileOf: (use: EdgeUse) => string): GapPlace[] {
  return uniqueBy(uses, fileOf).map((first) => {
    const filePath = fileOf(first);
    const inFile = uses.filter((use) => fileOf(use) === filePath);
    const known = inFile.filter(({ exact }) => exact !== false);

    return {
      filePath,
      lines: uniqueBy(known, ({ start }) => start.line).map(({ start }) => start.line),
      isOldCode: inFile.some(({ side }) => side === Side.base),
      isPartlyUnknown: known.length < inFile.length,
    };
  });
}

export function gapGroups(walkthrough: Walkthrough, stories: readonly ReviewStory[]): GapGroup[] {
  const refTo = codeRefs(stories, walkthrough.context.symbols);
  const oldPathOf = oldPathsIn(walkthrough, stories);

  const gapOf = ({ from, kind, toHint }: UnresolvedEdge, uses: readonly EdgeUse[]): Gap => {
    const isOldCode = uses.some(({ side }) => side === Side.base);
    const ownFile = isOldCode ? oldPathOf(from) : from.filePath;

    return {
      text: toHint,
      kind,
      code: refTo(from, { isOldCode }),
      places: placesOf(uses, (use) => use.filePath ?? ownFile),
    };
  };

  const found = walkthrough.edgeUses.flatMap(({ edge, uses }) =>
    edge.resolved ? [] : [{ reason: edge.reason, gap: gapOf(edge, uses) }],
  );

  return uniqueBy(found, ({ reason }) => reason).map(({ reason }) => ({
    reason,
    gaps: found.filter((entry) => entry.reason === reason).map(({ gap }) => gap),
  }));
}

export function countGaps(groups: readonly GapGroup[]): number {
  return groups.reduce((sum, { gaps }) => sum + gaps.length, 0);
}
