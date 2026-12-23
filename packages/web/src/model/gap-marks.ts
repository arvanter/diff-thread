import { Side, type UnresolvedReason } from '@diffthread/core/types';
import type { CodeFile } from './code-files.js';
import { compareSpots, type CodeSpot } from './code-spots.js';
import { compareTexts, lookupBy } from './collections.js';
import type { Gap, GapGroup } from './gaps.js';
import { fileKey, type RepoFile } from './repo-files.js';

export interface GapMark {
  gap: Gap;
  reason: UnresolvedReason;
  spot: CodeSpot;
  /** The row it ends in, or the first of its template when its own place isn't known. */
  row: number;
}

type PlacedGap = Omit<GapMark, 'row'>;

function keyOn(side: Side, file: RepoFile): string {
  return `${side} ${fileKey(file)}`;
}

function fromTopToBottom(left: GapMark, right: GapMark): number {
  return (
    left.row - right.row ||
    compareSpots(left.spot, right.spot) ||
    compareTexts(left.gap.text, right.gap.text) ||
    compareTexts(left.reason, right.reason)
  );
}

/** The gaps in a file whose lines are in the package, from top to bottom. */
export function gapMarks(groups: readonly GapGroup[]): (file: CodeFile) => GapMark[] {
  const placed = groups.flatMap(({ reason, gaps }) =>
    gaps.flatMap((gap) => gap.spots.map((spot): PlacedGap => ({ gap, reason, spot }))),
  );
  const placedIn = lookupBy(placed, ({ gap, spot }) =>
    keyOn(spot.side, { ...gap.code.symbol, filePath: spot.filePath }),
  );

  return (file) =>
    [
      ...placedIn(keyOn(Side.head, file)),
      ...placedIn(keyOn(Side.base, { ...file, filePath: file.oldFilePath ?? file.filePath })),
    ]
      .flatMap((found) => {
        const { side, start, end, isExact } = found.spot;
        const row = file.rowAt(side, isExact ? end.line : start.line);

        return row === undefined ? [] : [{ ...found, row }];
      })
      .sort(fromTopToBottom);
}
