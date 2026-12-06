import { ts } from 'ts-morph';
import type { Span, SymbolEntry } from './symbol-index.js';

export interface Token {
  start: number;
  text: string;
  context: ts.SyntaxKind;
}

export type OwnToken = Pick<Token, 'text' | 'context'>;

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

function isInside(inner: Span, outer: Span): boolean {
  return outer.start <= inner.start && inner.end <= outer.end;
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
  const nested = nestedSpans(entry, entries);

  return tokens
    .filter((token) => inSpans(token.start, entry.spans) && !inSpans(token.start, nested))
    .map(({ text, context }) => ({ text, context }));
}
