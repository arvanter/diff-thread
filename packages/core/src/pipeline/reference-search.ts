import { ts } from 'ts-morph';
import { SymbolKind, symbolIdToKey, type Edge } from '../types/index.js';
import { compareCodePoints } from '../util/index.js';
import type { TargetSide } from './edge-targets.js';
import { extendingClass, ownConstructor } from './inherited-constructor.js';
import { firstDeclaration, type SymbolEntry } from './symbol-index.js';
import { walkSymbol, type Located, type LocatedSymbol } from './symbol-walk.js';

export interface Caller {
  key: string;
  caller: Located;
  edges: Edge[];
}

const servicesBySide = new WeakMap<TargetSide, ts.LanguageService>();
const referencesBySide = new WeakMap<TargetSide, Map<ts.Node, ts.ReferenceEntry[]>>();

function languageService(side: TargetSide): ts.LanguageService {
  let service = servicesBySide.get(side);

  if (service === undefined) {
    service = side.loaded.project.getLanguageService().compilerObject;
    servicesBySide.set(side, service);
  }

  return service;
}

export function isSearchable(entry: SymbolEntry): boolean {
  return entry.kind !== SymbolKind.module && firstDeclaration(entry) !== undefined;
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

  return isWiring(node) ? undefined : locatedAt(side, node, repoId);
}

function referencesTo(side: TargetSide, declaration: ts.Node): ts.ReferenceEntry[] {
  let found = referencesBySide.get(side);

  if (found === undefined) {
    found = new Map();
    referencesBySide.set(side, found);
  }

  const cached = found.get(declaration);

  if (cached !== undefined) {
    return cached;
  }

  const file = declaration.getSourceFile();
  const groups =
    languageService(side).findReferences(file.fileName, searchPosition(declaration, file)) ?? [];
  const references = groups.flatMap((group) => group.references);

  found.set(declaration, references);

  return references;
}

function constructs(side: TargetSide, node: ts.Node): boolean {
  const type = side.checker.getTypeAtLocation(node);

  return side.checker.getSignaturesOfType(type, ts.SignatureKind.Construct).length > 0;
}

function isConstructingVariable(side: TargetSide, node: ts.Node): node is ts.VariableDeclaration {
  return (
    ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && constructs(side, node.name)
  );
}

function isTypeQuery(type: ts.TypeNode | undefined, child: ts.Node): boolean {
  return type === child && ts.isTypeQueryNode(child);
}

function holderAt(side: TargetSide, node: ts.Node, child: ts.Node): ts.Node | undefined {
  if (ts.isHeritageClause(node)) {
    return extendingClass(node);
  }

  if (ts.isVariableDeclaration(node)) {
    const holds = node.initializer === child || isTypeQuery(node.type, child);

    return holds && isConstructingVariable(side, node) ? node : undefined;
  }

  if (ts.isParameter(node)) {
    return isTypeQuery(node.type, child) ? node.parent : undefined;
  }

  return ts.isExportAssignment(node) && constructs(side, node.expression) ? node : undefined;
}

function isTypeBoundary(node: ts.Node): boolean {
  return (
    ts.isTypeNode(node) && !ts.isExpressionWithTypeArguments(node) && !ts.isTypeQueryNode(node)
  );
}

function endsHolderSearch(node: ts.Node): boolean {
  return (
    isTypeBoundary(node) ||
    ts.isHeritageClause(node) ||
    ts.isVariableDeclaration(node) ||
    ts.isParameter(node) ||
    ts.isExportAssignment(node) ||
    ts.isStatement(node) ||
    ts.isFunctionLike(node) ||
    ts.isClassLike(node)
  );
}

function holderOf(side: TargetSide, reference: ts.ReferenceEntry): ts.Node | undefined {
  const file = side.program.getSourceFile(reference.fileName);

  if (file === undefined || side.isExternal(file)) {
    return undefined;
  }

  let child = nodeAt(file, reference.textSpan.start);

  if (ts.isSourceFile(child)) {
    return undefined;
  }

  for (let node = child.parent; !ts.isSourceFile(node); node = node.parent) {
    if (endsHolderSearch(node)) {
      return holderAt(side, node, child);
    }

    child = node;
  }

  return undefined;
}

function holdingVariable(node: ts.ClassExpression): ts.VariableDeclaration | undefined {
  const holder = ts.findAncestor(node.parent, endsHolderSearch);

  return holder !== undefined && ts.isVariableDeclaration(holder) ? holder : undefined;
}

function searchedNode(node: ts.Node): ts.Node | undefined {
  if (!ts.isClassLike(node)) {
    return node;
  }

  const holder = ts.isClassExpression(node) ? holdingVariable(node) : undefined;

  if (holder !== undefined || node.name !== undefined) {
    return holder ?? node;
  }

  return (ts.getCombinedModifierFlags(node) & ts.ModifierFlags.Default) !== 0 ? node : undefined;
}

interface InheritingSearch {
  seen: Set<ts.Node>;
  queue: ts.Node[];
  proposed: ts.Node[];
  followsClasses: boolean;
}

function arrive(search: InheritingSearch, holder: ts.Node): void {
  const own = ts.isClassLike(holder) ? ownConstructor(holder) : undefined;

  search.seen.add(holder);

  if (ts.isFunctionLike(holder)) {
    search.proposed.push(holder);

    return;
  }

  if (ts.isClassLike(holder)) {
    search.proposed.push(own ?? holder);
  }

  if (own === undefined && (search.followsClasses || !ts.isClassLike(holder))) {
    search.queue.push(holder);
  }
}

function searchFrom(side: TargetSide, search: InheritingSearch, searched: ts.Node): void {
  for (const reference of referencesTo(side, searched)) {
    const holder = holderOf(side, reference);

    if (holder !== undefined && !search.seen.has(holder)) {
      arrive(search, holder);
    }
  }
}

async function inheritingNodes(
  side: TargetSide,
  start: ts.Node,
  pause: () => Promise<void>,
): Promise<ts.Node[]> {
  const search: InheritingSearch = {
    seen: new Set([start]),
    queue: [start],
    proposed: [],
    followsClasses: ts.isClassLike(start) && ownConstructor(start) !== undefined,
  };

  for (const current of search.queue) {
    const searched = searchedNode(current);

    if (searched !== undefined) {
      await pause();
      searchFrom(side, search, searched);
    }
  }

  return search.proposed;
}

function inheritingStart(
  side: TargetSide,
  target: LocatedSymbol,
  declaration: ts.Node,
): ts.Node | undefined {
  if (ts.isConstructorDeclaration(declaration)) {
    return declaration.parent;
  }

  const classLike = target.entry.declarations.find(ts.isClassLike);

  if (classLike !== undefined) {
    return ownConstructor(classLike) === undefined ? classLike : undefined;
  }

  return isConstructingVariable(side, declaration) ? declaration : undefined;
}

function locatedAt(side: TargetSide, node: ts.Node, repoId: string): LocatedSymbol | undefined {
  const found = side.enclosing(node, repoId);

  return found?.entry === undefined
    ? undefined
    : { side, symbol: found.symbol, entry: found.entry };
}

async function candidatesOf(
  target: LocatedSymbol,
  declaration: ts.Node,
  pause: () => Promise<void>,
): Promise<LocatedSymbol[]> {
  const { side, symbol } = target;
  const targetKey = symbolIdToKey(symbol);
  const candidates = new Map<string, LocatedSymbol>();
  const start = inheritingStart(side, target, declaration);
  const inheriting = start === undefined ? [] : await inheritingNodes(side, start, pause);
  const found = [
    ...inheriting.map((node) => locatedAt(side, node, symbol.repoId)),
    ...referencesTo(side, declaration).map((reference) =>
      candidateAt(side, reference, symbol.repoId),
    ),
  ];

  for (const candidate of found) {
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

  for (const caller of await candidatesOf(target, declaration, pause)) {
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
