import { ts } from 'ts-morph';
import { changedLineNumbers, FileDiffStatus, type FileDiff } from '../types/index.js';
import { columnOf, lineCount, lineOf, sourcePositionOf } from './line-span.js';
import { isComment, ownTokens } from './own-tokens.js';
import { hasSameSignature, type ParsedSide } from './parsed-side.js';
import { signatureText } from './signature-text.js';
import {
  declarationName,
  firstDeclaration,
  namespaceName,
  type Span,
  type SymbolEntry,
} from './symbol-index.js';

export interface FileSides {
  diff: FileDiff;
  base: ParsedSide;
  head: ParsedSide;
}

export function declaredLine({ base, head }: FileSides, qualifiedName: string): number {
  const side = head.entry(qualifiedName) === undefined ? base : head;
  const entry = side.entry(qualifiedName);
  const declaration = entry === undefined ? undefined : firstDeclaration(entry);

  if (declaration !== undefined) {
    return sourcePositionOf(declaration).line;
  }

  const shared = entry?.sharedLines[0];

  if (side.file === undefined || shared === undefined) {
    throw new Error(`no line found for ${qualifiedName}, which has no changed line of its own`);
  }

  return lineOf(side.file, shared.start);
}

function declaredSpans(entry: SymbolEntry): Span[] {
  return entry.declarations
    .filter((declaration) => !ts.isSourceFile(declaration))
    .map((declaration) => ({ start: declaration.getStart(), end: declaration.end }));
}

function declaredText(side: ParsedSide, entry: SymbolEntry): string {
  return JSON.stringify(
    declaredSpans(entry).map((span) => side.file?.text.slice(span.start, span.end)),
  );
}

function declaredCode(side: ParsedSide, entry: SymbolEntry): string {
  const others = side.entries.filter((other) => other !== entry);
  const tokens = ownTokens(side.tokens(), { ...entry, spans: declaredSpans(entry) }, others);

  return JSON.stringify(tokens.filter((token) => !isComment(token)));
}

function isChangedOnBothSides({ base, head }: FileSides, before: SymbolEntry): boolean {
  const after = head.entry(before.qualifiedName);

  if (after === undefined) {
    return false;
  }

  return (
    !hasSameSignature(before, after) ||
    (declaredText(base, before) !== declaredText(head, after) &&
      declaredCode(base, before) !== declaredCode(head, after))
  );
}

interface Container {
  kind: ts.SyntaxKind;
  name: string;
}

function containerOf(node: ts.Node): Container | undefined {
  if (ts.isModuleDeclaration(node)) {
    return { kind: node.kind, name: namespaceName(node) };
  }

  const name = ts.isClassDeclaration(node) ? declarationName(node) : undefined;

  return name === undefined ? undefined : { kind: node.kind, name };
}

function containerPath(node: ts.Node): Container[] {
  const path: Container[] = [];

  for (let current = node; !ts.isSourceFile(current); current = current.parent) {
    const container = containerOf(current);

    if (container !== undefined) {
      path.unshift(container);
    }
  }

  return path;
}

function collectContainers(node: ts.Node, found: Set<string>): void {
  if (containerOf(node) !== undefined) {
    found.add(JSON.stringify(containerPath(node)));
  }

  if (ts.isModuleDeclaration(node) && node.body !== undefined) {
    collectContainers(node.body, found);
  }

  if (ts.isSourceFile(node) || ts.isModuleBlock(node)) {
    node.statements.forEach((statement) => {
      collectContainers(statement, found);
    });
  }
}

function containersOf(side: ParsedSide): ReadonlySet<string> {
  const found = new Set<string>();

  if (side.file !== undefined) {
    collectContainers(side.file, found);
  }

  return found;
}

function lostContainer(entry: SymbolEntry, otherContainers: ReadonlySet<string>): boolean {
  const declaration = firstDeclaration(entry);
  const path = declaration === undefined ? [] : containerPath(declaration.parent);

  return path.length === 0 || !otherContainers.has(JSON.stringify(path));
}

function changedLineTotals(file: ts.SourceFile, changed: readonly number[]): number[] {
  const changedLines = new Set(changed);
  const totals = [0];

  for (let line = 1; line <= lineCount(file); line += 1) {
    totals.push((totals[line - 1] ?? 0) + (changedLines.has(line) ? 1 : 0));
  }

  return totals;
}

function placeOf(
  file: ts.SourceFile,
  changedUpTo: readonly number[],
  entry: SymbolEntry,
): string | undefined {
  const edges: number[] = [];

  for (const { start, end } of entry.spans) {
    for (const position of [start, end]) {
      const line = lineOf(file, position);
      const changedBefore = changedUpTo[line - 1] ?? 0;

      if (changedUpTo[line] !== changedBefore) {
        return undefined;
      }

      edges.push(line - changedBefore, columnOf(file, position));
    }
  }

  return JSON.stringify([entry.kind, signatureText(entry), edges]);
}

function entriesOnlyIn(side: ParsedSide, other: ParsedSide): SymbolEntry[] {
  return side.entries.filter(
    (entry) =>
      other.entry(entry.qualifiedName) === undefined && firstDeclaration(entry) !== undefined,
  );
}

type Places = ReadonlyMap<SymbolEntry, string>;

function movablePlaces(
  entries: readonly SymbolEntry[],
  sides: { own: ParsedSide; other: ParsedSide },
  changed: readonly number[],
): Places {
  const places = new Map<SymbolEntry, string>();
  const { file } = sides.own;

  if (file === undefined) {
    return places;
  }

  const containers = containersOf(sides.other);
  const changedUpTo = changedLineTotals(file, changed);

  for (const entry of entries) {
    const place = lostContainer(entry, containers) ? placeOf(file, changedUpTo, entry) : undefined;

    if (place !== undefined) {
      places.set(entry, place);
    }
  }

  return places;
}

function withoutPlacesIn(
  entries: readonly SymbolEntry[],
  own: Places,
  other: Places,
): SymbolEntry[] {
  const taken = new Set(other.values());

  return entries.filter((entry) => {
    const place = own.get(entry);

    return place === undefined || !taken.has(place);
  });
}

function addedOrRemoved(
  { diff, base, head }: FileSides,
  isUnsliced: (entry: SymbolEntry) => boolean,
): SymbolEntry[] {
  const removed = entriesOnlyIn(base, head).filter(isUnsliced);
  const added = entriesOnlyIn(head, base).filter(isUnsliced);

  if (removed.length === 0 || added.length === 0) {
    return [...removed, ...added];
  }

  const changed = diff.hunks.map(changedLineNumbers);
  const basePlaces = movablePlaces(
    removed,
    { own: base, other: head },
    changed.flatMap((lines) => lines.base),
  );
  const headPlaces = movablePlaces(
    added,
    { own: head, other: base },
    changed.flatMap((lines) => lines.head),
  );

  return [
    ...withoutPlacesIn(removed, basePlaces, headPlaces),
    ...withoutPlacesIn(added, headPlaces, basePlaces),
  ];
}

function isInProgramOnOneSideOnly({ diff, base, head }: FileSides): boolean {
  const isOnBothSides =
    diff.status !== FileDiffStatus.added && diff.status !== FileDiffStatus.deleted;

  return isOnBothSides && (base.file === undefined) !== (head.file === undefined);
}

export function linelessSymbols(sides: FileSides, sliced: ReadonlySet<string>): string[] {
  if (sides.diff.hunks.length === 0 || isInProgramOnOneSideOnly(sides)) {
    return [];
  }

  const isUnsliced = (entry: SymbolEntry): boolean => !sliced.has(entry.qualifiedName);

  return [
    ...addedOrRemoved(sides, isUnsliced),
    ...sides.base.entries.filter(isUnsliced).filter((entry) => isChangedOnBothSides(sides, entry)),
  ].map((entry) => entry.qualifiedName);
}
