import {
  ChangeKind,
  DiffLineMarker,
  changedLineNumbers,
  isBlankDiffLine,
  type DiffHunk,
  type SymbolChange,
} from '@diffthread/core/types';

export interface Place {
  filePath: string;
  line?: number;
  isOldCode: boolean;
}

interface MarkedLines {
  lines: readonly string[];
  numbers: readonly number[];
}

type FirstLine = (marked: MarkedLines) => number | undefined;

const firstCodeLine: FirstLine = ({ lines, numbers }) =>
  numbers[lines.findIndex((line) => !isBlankDiffLine(line))];

const firstLine: FirstLine = ({ numbers }) => numbers[0];

function oldPathOf({ symbol, oldFilePath }: SymbolChange, hunk: DiffHunk): string {
  return hunk.filePath === symbol.filePath ? (oldFilePath ?? hunk.filePath) : hunk.filePath;
}

function placeIn(change: SymbolChange, hunk: DiffHunk, pick: FirstLine): Place | undefined {
  const { base, head } = changedLineNumbers(hunk);
  const marked = (marker: DiffLineMarker, numbers: readonly number[]): MarkedLines => ({
    lines: hunk.lines.filter((line) => line.startsWith(marker)),
    numbers,
  });

  const newLine =
    change.change === ChangeKind.removed ? undefined : pick(marked(DiffLineMarker.added, head));

  if (newLine !== undefined) {
    return { filePath: hunk.filePath, line: newLine, isOldCode: false };
  }

  const oldLine = pick(marked(DiffLineMarker.removed, base));

  return oldLine === undefined
    ? undefined
    : { filePath: oldPathOf(change, hunk), line: oldLine, isOldCode: true };
}

function declaredPlace({ change, line, oldFilePath, symbol }: SymbolChange): Place {
  const isOldCode = change === ChangeKind.removed;

  return {
    filePath: isOldCode ? (oldFilePath ?? symbol.filePath) : symbol.filePath,
    ...(line === undefined ? {} : { line }),
    isOldCode,
  };
}

export function placeOf(change: SymbolChange): Place {
  const firstIn = (hunks: readonly DiffHunk[], pick: FirstLine): Place | undefined =>
    hunks.map((hunk) => placeIn(change, hunk, pick)).find((place) => place !== undefined);

  return (
    firstIn(change.hunks, firstCodeLine) ??
    firstIn(change.hunks.slice(0, 1), firstLine) ??
    declaredPlace(change)
  );
}
