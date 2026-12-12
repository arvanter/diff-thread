import { ts } from 'ts-morph';
import { SymbolKind, symbolIdToKey, type Edge } from '../types/index.js';
import { compareCodePoints } from '../util/index.js';
import type { TargetSide } from './edge-targets.js';
import type { SymbolEntry } from './symbol-index.js';
import { walkSymbol, type Located, type LocatedSymbol } from './symbol-walk.js';

export interface Caller {
  key: string;
  caller: Located;
  edges: Edge[];
}

const servicesBySide = new WeakMap<TargetSide, ts.LanguageService>();

function languageService(side: TargetSide): ts.LanguageService {
  let service = servicesBySide.get(side);

  if (service === undefined) {
    service = side.loaded.project.getLanguageService().compilerObject;
    servicesBySide.set(side, service);
  }

  return service;
}

export function firstDeclaration(entry: SymbolEntry): ts.Node | undefined {
  let first: ts.Node | undefined;

  for (const declaration of entry.declarations) {
    if (!ts.isSourceFile(declaration) && (first === undefined || declaration.pos < first.pos)) {
      first = declaration;
    }
  }

  return first;
}

export function isSearchable(entry: SymbolEntry): boolean {
  return (
    entry.kind !== SymbolKind.module &&
    firstDeclaration(entry) !== undefined &&
    !entry.declarations.every(ts.isSetAccessorDeclaration)
  );
}

function keywordStart(node: ts.Node, kind: ts.SyntaxKind, file: ts.SourceFile): number {
  const modifier = ts.canHaveModifiers(node)
    ? ts.getModifiers(node)?.find((candidate) => candidate.kind === kind)
    : undefined;
  const keyword = modifier ?? node.getChildren(file).find((child) => child.kind === kind);

  return (keyword ?? node).getStart(file);
}

function isNamedDeclaration(node: ts.Node): node is ts.NamedDeclaration {
  return 'name' in node;
}

function searchPosition(declaration: ts.Node, file: ts.SourceFile): number {
  if (ts.isConstructorDeclaration(declaration)) {
    return keywordStart(declaration, ts.SyntaxKind.ConstructorKeyword, file);
  }

  if (ts.isExportAssignment(declaration)) {
    return declaration.isExportEquals === true
      ? declaration.getStart(file)
      : keywordStart(declaration, ts.SyntaxKind.DefaultKeyword, file);
  }

  const name = isNamedDeclaration(declaration) ? ts.getNameOfDeclaration(declaration) : undefined;

  if (name === undefined) {
    return keywordStart(declaration, ts.SyntaxKind.DefaultKeyword, file);
  }

  return ts.isComputedPropertyName(name) ? name.expression.getStart(file) : name.getStart(file);
}

function nodeAt(file: ts.SourceFile, position: number): ts.Node {
  let current: ts.Node = file;

  for (;;) {
    const child = ts.forEachChild(current, (candidate) =>
      candidate.getStart(file) <= position && position < candidate.end ? candidate : undefined,
    );

    if (child === undefined) {
      return current;
    }

    current = child;
  }
}

function isWiring(node: ts.Node): boolean {
  return (
    ts.findAncestor(
      node,
      (ancestor) =>
        ts.isImportDeclaration(ancestor) ||
        ts.isImportEqualsDeclaration(ancestor) ||
        ts.isExportDeclaration(ancestor) ||
        (ts.isExportAssignment(ancestor) && ts.isIdentifier(ancestor.expression)),
    ) !== undefined
  );
}

function candidateAt(
  side: TargetSide,
  reference: ts.ReferenceEntry,
  repoId: string,
): LocatedSymbol | undefined {
  const file = side.program.getSourceFile(reference.fileName);

  if (file === undefined || side.isExternal(file)) {
    return undefined;
  }

  const node = nodeAt(file, reference.textSpan.start);
  const found = isWiring(node) ? undefined : side.enclosing(node, repoId);

  return found?.entry === undefined
    ? undefined
    : { side, symbol: found.symbol, entry: found.entry };
}

function candidatesOf(target: LocatedSymbol, declaration: ts.Node): LocatedSymbol[] {
  const { side, symbol } = target;
  const file = declaration.getSourceFile();
  const groups =
    languageService(side).findReferences(file.fileName, searchPosition(declaration, file)) ?? [];
  const targetKey = symbolIdToKey(symbol);
  const candidates = new Map<string, LocatedSymbol>();

  for (const reference of groups.flatMap((group) => group.references)) {
    const candidate = candidateAt(side, reference, symbol.repoId);
    const key = candidate === undefined ? targetKey : symbolIdToKey(candidate.symbol);

    if (candidate !== undefined && key !== targetKey && !candidates.has(key)) {
      candidates.set(key, candidate);
    }
  }

  return [...candidates.entries()]
    .sort(([left], [right]) => compareCodePoints(left, right))
    .map(([, candidate]) => candidate);
}

export async function callersOf(
  target: LocatedSymbol,
  pause: () => Promise<void>,
): Promise<Caller[]> {
  const declaration = firstDeclaration(target.entry);

  if (declaration === undefined || !isSearchable(target.entry)) {
    return [];
  }

  const targetKey = symbolIdToKey(target.symbol);
  const callers: Caller[] = [];

  for (const caller of candidatesOf(target, declaration)) {
    await pause();

    const edges = walkSymbol(caller).filter(
      (edge) => edge.resolved && symbolIdToKey(edge.to) === targetKey,
    );

    if (edges.length > 0) {
      callers.push({ key: symbolIdToKey(caller.symbol), caller, edges });
    }
  }

  return callers;
}
