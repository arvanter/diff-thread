import type { CodeFile } from './code-files.js';
import { isInFile, type CodeSpot } from './code-spots.js';
import { areChangesKnown } from './file-limits.js';
import type { LinkPlace } from './link-places.js';

/** A place where one piece of code uses another, in a file whose lines are in the package. */
export interface PlaceMark {
  place: LinkPlace;
  /** Among all places of the link; it counts from 1. */
  number: number;
  /** The row it ends in, or the first of its template when its own place isn't known. */
  row: number;
  /** Whether one of its lines changed; absent when that isn't known. */
  isChanged?: boolean;
}

function hasChanged(
  { side, start, end }: CodeSpot,
  { rows, limits, rowAt }: CodeFile,
): boolean | undefined {
  const lines = Array.from({ length: end.line - start.line + 1 }, (_, index) => {
    const row = rowAt(side, start.line + index);

    return row === undefined ? undefined : rows[row];
  });

  if (lines.some((line) => line?.owner !== undefined)) {
    return true;
  }

  return areChangesKnown(limits) && !lines.includes(undefined) ? false : undefined;
}

export function placeMarks(places: readonly LinkPlace[], file: CodeFile): PlaceMark[] {
  return places.flatMap((place, index) => {
    const { spot } = place;
    const { side, start, end, isExact } = spot;
    const row = isInFile(spot, file)
      ? file.rowAt(side, isExact ? end.line : start.line)
      : undefined;
    const isChanged = isExact ? hasChanged(spot, file) : undefined;

    return row === undefined
      ? []
      : [{ place, number: index + 1, row, ...(isChanged === undefined ? {} : { isChanged }) }];
  });
}
