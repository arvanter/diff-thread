import { Side, type EdgeUse, type EdgeUses } from '@diffthread/core/types';
import { uniqueBy } from './collections.js';
import type { RepoFile } from './repo-files.js';

/** A place where code uses something. */
export interface CodeSpot extends Pick<EdgeUse, 'side' | 'start' | 'end'> {
  /** On its own side. */
  filePath: string;
  /** False when it stands for a whole template, because the place in it is not known. */
  isExact: boolean;
}

/** The lines of a file with such places in them, on one side. */
export interface SpotLines {
  filePath: string;
  lines: number[];
  isOldCode: boolean;
  isPartlyUnknown: boolean;
}

/** By the path that the file has on the side of the place. */
export function isInFile(
  { side, filePath }: CodeSpot,
  { filePath: path, oldFilePath = path }: { filePath: string; oldFilePath?: string },
): boolean {
  return filePath === (side === Side.base ? oldFilePath : path);
}

export function spotsOf(
  { edge, uses }: EdgeUses,
  oldPathOf: (file: RepoFile) => string,
): CodeSpot[] {
  return uses.map(({ side, filePath, start, end, exact }) => ({
    side,
    filePath: filePath ?? (side === Side.base ? oldPathOf(edge.from) : edge.from.filePath),
    start,
    end,
    isExact: exact !== false,
  }));
}

/** By line and column in the file, those of the new code first, and an exact place before a template. */
export function compareSpots(left: CodeSpot, right: CodeSpot): number {
  const sideOrder = Number(left.side === Side.base) - Number(right.side === Side.base);

  return (
    sideOrder ||
    left.start.line - right.start.line ||
    left.start.column - right.start.column ||
    left.end.line - right.end.line ||
    left.end.column - right.end.column ||
    Number(right.isExact) - Number(left.isExact)
  );
}

export function linesOfSpots(spots: readonly CodeSpot[]): SpotLines[] {
  return uniqueBy(spots, ({ side, filePath }) => `${side} ${filePath}`).map(
    ({ side, filePath }) => {
      const inFile = spots.filter((spot) => spot.side === side && spot.filePath === filePath);
      const known = inFile.filter(({ isExact }) => isExact);
      const lines = uniqueBy(known, ({ start }) => start.line).map(({ start }) => start.line);

      return {
        filePath,
        lines: lines.sort((left, right) => left - right),
        isOldCode: side === Side.base,
        isPartlyUnknown: known.length < inFile.length,
      };
    },
  );
}
