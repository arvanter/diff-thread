import {
  ChangeKind,
  StoryStepType,
  changedLineNumbers,
  symbolIdToKey,
  type ContextSymbol,
  type Story,
  type StoryStep,
  type SymbolChange,
  type SymbolId,
} from '@diffthread/core';

export type ContextLines = ReadonlyMap<string, number>;

export function contextLines(symbols: readonly ContextSymbol[]): ContextLines {
  return new Map(symbols.map((entry) => [symbolIdToKey(entry.symbol), entry.line]));
}

function location(change: SymbolChange): string {
  const [first] = change.hunks;

  if (first === undefined) {
    return change.symbol.filePath;
  }

  const { base, head } = changedLineNumbers(first);
  const [headLine] = head;

  if (change.change !== ChangeKind.removed && headLine !== undefined) {
    return `${first.filePath}:${String(headLine)}`;
  }

  const file =
    first.filePath === change.symbol.filePath
      ? (change.oldFilePath ?? first.filePath)
      : first.filePath;
  const [baseLine] = base;

  return baseLine === undefined ? file : `${file}:${String(baseLine)} in the old code`;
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
