import type { ts } from 'ts-morph';
import type { EdgeUse, SourcePosition } from '../types/index.js';
import type { Span, SymbolEntry } from './symbol-index.js';

const lineStartsByFile = new WeakMap<ts.SourceFile, number[]>();

function gitLineStarts(file: ts.SourceFile): number[] {
  const cached = lineStartsByFile.get(file);

  if (cached !== undefined) {
    return cached;
  }

  const starts = [0];

  for (
    let index = file.text.indexOf('\n');
    index >= 0;
    index = file.text.indexOf('\n', index + 1)
  ) {
    starts.push(index + 1);
  }

  lineStartsByFile.set(file, starts);

  return starts;
}

export function lineCount(file: ts.SourceFile): number {
  return gitLineStarts(file).length;
}

export function lineOf(file: ts.SourceFile, position: number): number {
  const starts = gitLineStarts(file);
  let low = 0;
  let high = starts.length - 1;

  while (low < high) {
    const middle = Math.ceil((low + high) / 2);

    if ((starts[middle] ?? 0) <= position) {
      low = middle;
    } else {
      high = middle - 1;
    }
  }

  return low + 1;
}

export function columnOf(file: ts.SourceFile, position: number): number {
  return position - (gitLineStarts(file)[lineOf(file, position) - 1] ?? 0);
}

export type SourceRange = Pick<EdgeUse, 'start' | 'end'>;

function positionAt(file: ts.SourceFile, offset: number): SourcePosition {
  return { line: lineOf(file, offset), column: columnOf(file, offset) };
}

export function sourcePositionOf(node: ts.Node): SourcePosition {
  const file = node.getSourceFile();

  return positionAt(file, node.getStart(file));
}

export function sourceRangeOf(node: ts.Node): SourceRange {
  const file = node.getSourceFile();

  return { start: positionAt(file, node.getStart(file)), end: positionAt(file, node.getEnd()) };
}

export const FILE_START: SourcePosition = { line: 1, column: 0 };

export function compareSourcePositions(left: SourcePosition, right: SourcePosition): number {
  return left.line - right.line || left.column - right.column;
}

export function lineRange(file: ts.SourceFile, line: number): Span | undefined {
  const starts = gitLineStarts(file);
  const start = starts[line - 1];

  if (start === undefined) {
    return undefined;
  }

  const text = file.text.slice(start, starts[line] ?? file.text.length);
  const first = text.search(/\S/);

  return first < 0
    ? { start, end: start }
    : { start: start + first, end: start + text.trimEnd().length };
}

export function smallestContaining(
  entries: readonly SymbolEntry[],
  range: Span,
): SymbolEntry | undefined {
  let best: SymbolEntry | undefined;
  let bestLength = Number.POSITIVE_INFINITY;

  for (const entry of entries) {
    for (const span of entry.spans) {
      const length = span.end - span.start;

      if (span.start <= range.start && range.end <= span.end && length < bestLength) {
        best = entry;
        bestLength = length;
      }
    }
  }

  return best;
}

export function overlapsAny(entries: readonly SymbolEntry[], range: Span): boolean {
  return entries.some((entry) =>
    entry.spans.some((span) => span.start < range.end && range.start < span.end),
  );
}

export function isSharedLine(entries: readonly SymbolEntry[], range: Span): boolean {
  return smallestContaining(entries, range) === undefined && overlapsAny(entries, range);
}
