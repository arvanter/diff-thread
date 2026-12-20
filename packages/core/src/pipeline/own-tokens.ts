import { ts } from 'ts-morph';
import type { Span, SymbolEntry } from './symbol-index.js';

export interface Token {
  start: number;
  text: string;
  context: ts.SyntaxKind;
}

export type OwnToken = Pick<Token, 'text' | 'context'>;

export function isComment(token: OwnToken): boolean {
  return token.context === ts.SyntaxKind.Unknown;
}

function commentsBefore(leaf: ts.Node, file: ts.SourceFile): Token[] {
  const ranges = [
    ...(ts.getTrailingCommentRanges(file.text, leaf.pos) ?? []),
    ...(ts.getLeadingCommentRanges(file.text, leaf.pos) ?? []),
  ];

  const unique = ranges.filter(
    (range, index) => ranges.findIndex((other) => other.pos === range.pos) === index,
  );

  return unique.map((range) => ({
    start: range.pos,
    text: file.text.slice(range.pos, range.end).replace(/\s+/g, ' '),
    context: ts.SyntaxKind.Unknown,
  }));
}

function isTrivia(leaf: ts.Node, file: ts.SourceFile): boolean {
  const indentation = ts.isJsxText(leaf) && leaf.containsOnlyTriviaWhiteSpaces;

  return indentation || leaf.kind === ts.SyntaxKind.EndOfFileToken || leaf.getWidth(file) === 0;
}

function leafTokens(leaf: ts.Node, file: ts.SourceFile): Token[] {
  const comments = commentsBefore(leaf, file);

  if (isTrivia(leaf, file)) {
    return leaf.kind === ts.SyntaxKind.EndOfFileToken ? comments : [];
  }

  return [
    ...comments,
    {
      start: leaf.getStart(file),
      text: leaf.getText(file).replace(/\r\n/g, '\n'),
      context: leaf.parent.kind,
    },
  ];
}

export function fileTokens(file: ts.SourceFile): Token[] {
  const tokens: Token[] = [];
  const pending: ts.Node[] = [file];

  for (let node = pending.pop(); node !== undefined; node = pending.pop()) {
    const children = node.getChildren(file).filter((child) => !ts.isJSDoc(child));

    if (children.length > 0) {
      pending.push(...children.reverse());
    } else if (node.kind !== ts.SyntaxKind.SyntaxList) {
      tokens.push(...leafTokens(node, file));
    }
  }

  return tokens;
}

function inSpans(position: number, spans: readonly Span[]): boolean {
  return spans.some((span) => span.start <= position && position < span.end);
}

function mergeSpans(spans: readonly Span[]): Span[] {
  const merged: Span[] = [];

  for (const span of [...spans].sort(
    (left, right) => left.start - right.start || left.end - right.end,
  )) {
    const last = merged[merged.length - 1];

    if (last !== undefined && span.start <= last.end) {
      last.end = Math.max(last.end, span.end);
    } else {
      merged.push({ ...span });
    }
  }

  return merged;
}

function inMergedSpans(position: number, merged: readonly Span[]): boolean {
  let low = 0;
  let high = merged.length;

  while (low < high) {
    const middle = Math.floor((low + high) / 2);

    if ((merged[middle]?.end ?? 0) <= position) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }

  return (merged[low]?.start ?? Number.POSITIVE_INFINITY) <= position;
}

function isInside(inner: Span, outer: Span): boolean {
  return outer.start <= inner.start && inner.end <= outer.end;
}

export function nestedNames(entry: SymbolEntry, entries: readonly SymbolEntry[]): string[] {
  return entries
    .filter(
      (other) =>
        other !== entry &&
        other.spans.some((span) => entry.spans.some((own) => isInside(span, own))),
    )
    .map((other) => other.qualifiedName);
}

function nestedSpans(entry: SymbolEntry, entries: readonly SymbolEntry[]): Span[] {
  return entries
    .filter((other) => other !== entry)
    .flatMap((other) => other.spans)
    .filter((span) => entry.spans.some((own) => isInside(span, own) && span !== own));
}

export function ownTokens(
  tokens: readonly Token[],
  entry: SymbolEntry,
  entries: readonly SymbolEntry[],
): OwnToken[] {
  const nested = mergeSpans(nestedSpans(entry, entries));

  return tokens
    .filter((token) => inSpans(token.start, entry.spans) && !inMergedSpans(token.start, nested))
    .map(({ text, context }) => ({ text, context }));
}
