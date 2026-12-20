import {
  ChangeKind,
  DiffLineMarker,
  StoryStepType,
  changedLineNumbers,
  isBlankDiffLine,
  symbolIdToKey,
  type ContextSymbol,
  type DiffHunk,
  type Story,
  type StoryStep,
  type SymbolChange,
  type SymbolId,
} from '@diffthread/core';

export type ContextLines = ReadonlyMap<string, number>;

export function contextLines(symbols: readonly ContextSymbol[]): ContextLines {
  return new Map(symbols.map((entry) => [symbolIdToKey(entry.symbol), entry.line]));
}

function oldPathOf(change: SymbolChange, hunk: DiffHunk): string {
  return hunk.filePath === change.symbol.filePath
    ? (change.oldFilePath ?? hunk.filePath)
    : hunk.filePath;
}

function declaredLocation(change: SymbolChange): string {
  const { filePath } = change.symbol;

  if (change.line === undefined) {
    return filePath;
  }

  const place =
    change.change === ChangeKind.removed
      ? `${change.oldFilePath ?? filePath}:${String(change.line)} in the old code`
      : `${filePath}:${String(change.line)}`;

  return `${place}, no changed line of its own`;
}

function firstChangedLocation(change: SymbolChange): string {
  const [first] = change.hunks;

  if (first === undefined) {
    return declaredLocation(change);
  }

  const { base, head } = changedLineNumbers(first);
  const [headLine] = head;

  if (change.change !== ChangeKind.removed && headLine !== undefined) {
    return `${first.filePath}:${String(headLine)}`;
  }

  const [baseLine] = base;
  const file = oldPathOf(change, first);

  return baseLine === undefined ? file : `${file}:${String(baseLine)} in the old code`;
}

function firstCodeLine(
  hunk: DiffHunk,
  marker: DiffLineMarker,
  numbers: readonly number[],
): number | undefined {
  const index = hunk.lines
    .filter((line) => line.startsWith(marker))
    .findIndex((line) => !isBlankDiffLine(line));

  return index === -1 ? undefined : numbers[index];
}

function codeLocation(change: SymbolChange, hunk: DiffHunk): string | undefined {
  const { base, head } = changedLineNumbers(hunk);
  const headLine =
    change.change === ChangeKind.removed
      ? undefined
      : firstCodeLine(hunk, DiffLineMarker.added, head);

  if (headLine !== undefined) {
    return `${hunk.filePath}:${String(headLine)}`;
  }

  const baseLine = firstCodeLine(hunk, DiffLineMarker.removed, base);

  return baseLine === undefined
    ? undefined
    : `${oldPathOf(change, hunk)}:${String(baseLine)} in the old code`;
}

function location(change: SymbolChange): string {
  for (const hunk of change.hunks) {
    const found = codeLocation(change, hunk);

    if (found !== undefined) {
      return found;
    }
  }

  return firstChangedLocation(change);
}

export function changeLine(change: SymbolChange): string {
  return `${change.symbol.qualifiedName} (${change.kind}, ${change.change}) ${location(change)}`;
}

function viaSuffix(via: readonly SymbolId[] | undefined, lines: ContextLines): string {
  if (via === undefined || via.length === 0) {
    return '';
  }

  const hops = via.map((symbol) => {
    const line = lines.get(symbolIdToKey(symbol));
    const place = line === undefined ? symbol.filePath : `${symbol.filePath}:${String(line)}`;

    return `${symbol.qualifiedName} (${place})`;
  });

  return `, via ${hops.join(', ')}`;
}

function stepLine(step: StoryStep, lines: ContextLines): string {
  const indent = '  '.repeat(step.depth + 1);
  const via = viaSuffix(step.via, lines);

  switch (step.type) {
    case StoryStepType.full:
      return `${indent}${changeLine(step.step.symbolChange)}${via}`;
    case StoryStepType.sharedRef:
      return `${indent}${step.symbol.qualifiedName}: shown in story ${String(step.renderedInStoryIndex + 1)}${via}`;
  }
}

export function storyLines(stories: readonly Story[], lines: ContextLines): string[] {
  return stories.flatMap((story, index) => [
    '',
    `Story ${String(index + 1)}: ${story.entryPoint.qualifiedName}`,
    ...story.steps.map((step) => stepLine(step, lines)),
  ]);
}
