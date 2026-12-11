import { ts } from 'ts-morph';
import {
  ChangeKind,
  EdgeKind,
  FileDiffStatus,
  type UnresolvedReason,
  symbolIdToKey,
  type Edge,
  type FileDiff,
  type SymbolChange,
  type SymbolId,
} from '../types/index.js';
import { compareCodePoints } from '../util/index.js';
import { calleeHint, flatText } from './edge-hints.js';
import {
  calleeTargets,
  referenceTarget,
  TargetSide,
  typeTarget,
  type Target,
} from './edge-targets.js';
import type { LoadedProjects } from './load-projects.js';
import { nextTurn } from './next-turn.js';
import { Side } from './side.js';
import type { Span, SymbolEntry } from './symbol-index.js';
import { typeInfoOf, type ChangeTypeInfo } from './type-info.js';

export type { ChangeTypeInfo } from './type-info.js';

export interface BuildChangeGraphOptions {
  projects: LoadedProjects;
  /** The parsed diff, for the renames and deletions that decide a target's path. */
  files: FileDiff[];
  changes: SymbolChange[];
  signal?: AbortSignal;
}

export interface ChangeGraph {
  /**
   * Every changed symbol's outgoing edges to repo code, walked on head
   * (base for a removed symbol). Sorted by `from`, then resolved before
   * unresolved, then `to` or `toHint`, then kind, then reason.
   */
  edges: Edge[];
  /** Unchanged symbols loaded for context; never diffed. */
  contextSymbols: SymbolId[];
  /** One entry per change, in the order of `changes`. */
  typeInfo: ChangeTypeInfo[];
}

interface Walk {
  side: TargetSide;
  from: SymbolId;
  fromKey: string;
  names: ReadonlyMap<ts.Node, string>;
  found: Map<string, Edge>;
}

type Visitor = (node: ts.Node, walk: Walk) => void;

const CHUNK_SIZE = 25;

function resolvedKey(fromKey: string, toKey: string, kind: EdgeKind): string {
  return [fromKey, 'resolved', toKey, kind].join('\n');
}

function unresolvedKey(
  fromKey: string,
  { hint, kind, reason }: { hint: string; kind: EdgeKind; reason: UnresolvedReason },
): string {
  return [fromKey, 'unresolved', hint, kind, reason].join('\n');
}

function record(walk: Walk, kind: EdgeKind, found: { target: Target; hint: string }): void {
  const { target } = found;
  const { from } = walk;

  if ('to' in target) {
    const toKey = symbolIdToKey(target.to);

    if (toKey !== walk.fromKey) {
      walk.found.set(resolvedKey(walk.fromKey, toKey, kind), {
        resolved: true,
        from,
        to: target.to,
        kind,
      });
    }

    return;
  }

  if (!('reason' in target)) {
    return;
  }

  walk.found.set(unresolvedKey(walk.fromKey, { hint: found.hint, kind, reason: target.reason }), {
    resolved: false,
    from,
    toHint: found.hint,
    kind,
    reason: target.reason,
  });
}

function isWrittenInPlace(callee: ts.Expression): boolean {
  let current = callee;

  while (ts.isParenthesizedExpression(current)) {
    current = current.expression;
  }

  return (
    ts.isFunctionExpression(current) || ts.isArrowFunction(current) || ts.isClassExpression(current)
  );
}

function recordCall(walk: Walk, callee: ts.Expression, hint: string): void {
  if (callee.kind === ts.SyntaxKind.ImportKeyword || isWrittenInPlace(callee)) {
    return;
  }

  for (const target of calleeTargets(walk.side, callee, walk.from.repoId)) {
    record(walk, EdgeKind.call, { target, hint });
  }
}

const visitCall: Visitor = (node, walk) => {
  const { expression } = node as ts.CallExpression;

  recordCall(walk, expression, `${calleeHint(expression)}(...)`);
};

const visitNew: Visitor = (node, walk) => {
  const { expression } = node as ts.NewExpression;

  recordCall(walk, expression, `new ${calleeHint(expression)}(...)`);
};

const visitTaggedTemplate: Visitor = (node, walk) => {
  const { tag } = node as ts.TaggedTemplateExpression;

  recordCall(walk, tag, `${calleeHint(tag)}\`...\``);
};

function isConstAssertion(reference: ts.TypeReferenceNode): boolean {
  const { typeName, parent } = reference;

  return (
    ts.isIdentifier(typeName) &&
    typeName.text === 'const' &&
    (ts.isAsExpression(parent) || ts.isTypeAssertionExpression(parent))
  );
}

const visitTypeReference: Visitor = (node, walk) => {
  const reference = node as ts.TypeReferenceNode;
  const { typeName } = reference;

  if (isConstAssertion(reference)) {
    return;
  }

  record(walk, EdgeKind.typeUsage, {
    target: typeTarget(walk.side, typeName, walk.from.repoId),
    hint: flatText(typeName),
  });
};

function isNameChain(expression: ts.Expression): boolean {
  let current = expression;

  while (ts.isPropertyAccessExpression(current)) {
    current = current.expression;
  }

  return ts.isIdentifier(current);
}

const visitHeritageEntry: Visitor = (node, walk) => {
  const { expression, parent } = node as ts.ExpressionWithTypeArguments;

  if (ts.isHeritageClause(parent) && isNameChain(expression)) {
    record(walk, EdgeKind.typeUsage, {
      target: typeTarget(walk.side, expression, walk.from.repoId),
      hint: flatText(expression),
    });
  }
};

function isCallee(node: ts.Node): boolean {
  const { parent } = node;

  return (
    ((ts.isCallExpression(parent) || ts.isNewExpression(parent)) && parent.expression === node) ||
    (ts.isTaggedTemplateExpression(parent) && parent.tag === node)
  );
}

function isNonValueParent(parent: ts.Node): boolean {
  return (
    ts.isTypeReferenceNode(parent) ||
    ts.isQualifiedName(parent) ||
    ts.isExpressionWithTypeArguments(parent) ||
    ts.isImportSpecifier(parent) ||
    ts.isExportSpecifier(parent) ||
    ts.isImportClause(parent)
  );
}

function isReferencePosition(identifier: ts.Identifier): boolean {
  const { parent } = identifier;

  if (isCallee(identifier) || isNonValueParent(parent)) {
    return false;
  }

  if (ts.isPropertyAccessExpression(parent) && parent.name === identifier) {
    return !isCallee(parent);
  }

  if (ts.isShorthandPropertyAssignment(parent)) {
    return true;
  }

  return !('name' in parent && parent.name === identifier);
}

const visitIdentifier: Visitor = (node, walk) => {
  const identifier = node as ts.Identifier;

  if (isReferencePosition(identifier)) {
    record(walk, EdgeKind.reference, {
      target: referenceTarget(walk.side, identifier, walk.from.repoId),
      hint: flatText(identifier),
    });
  }
};

const VISITORS: ReadonlyMap<ts.SyntaxKind, Visitor> = new Map([
  [ts.SyntaxKind.CallExpression, visitCall],
  [ts.SyntaxKind.NewExpression, visitNew],
  [ts.SyntaxKind.TaggedTemplateExpression, visitTaggedTemplate],
  [ts.SyntaxKind.TypeReference, visitTypeReference],
  [ts.SyntaxKind.ExpressionWithTypeArguments, visitHeritageEntry],
  [ts.SyntaxKind.Identifier, visitIdentifier],
]);

function visit(node: ts.Node, walk: Walk): void {
  VISITORS.get(node.kind)?.(node, walk);

  ts.forEachChild(node, (child) => {
    const owner = walk.names.get(child);

    if (owner === undefined || owner === walk.from.qualifiedName) {
      visit(child, walk);
    }
  });
}

function classParts(declaration: ts.ClassDeclaration): ts.Node[] {
  return [
    ...(ts.getDecorators(declaration) ?? []),
    ...(declaration.heritageClauses ?? []),
    ...(declaration.typeParameters ?? []),
    ...declaration.members.filter(ts.isClassStaticBlockDeclaration),
  ];
}

function nodesWithin(file: ts.SourceFile, lines: readonly Span[]): ts.Node[] {
  const found: ts.Node[] = [];

  const collect = (node: ts.Node): void => {
    const start = node.getStart(file);

    if (lines.some((line) => line.start <= start && node.end <= line.end)) {
      found.push(node);
    } else if (lines.some((line) => start < line.end && line.start < node.end)) {
      ts.forEachChild(node, collect);
    }
  };

  ts.forEachChild(file, collect);

  return found;
}

function walkRoots(entry: SymbolEntry): ts.Node[] {
  return entry.declarations.flatMap((declaration) => {
    if (ts.isSourceFile(declaration)) {
      return [];
    }

    return ts.isClassDeclaration(declaration) ? classParts(declaration) : [declaration];
  });
}

function sharedLineRoots(entry: SymbolEntry): ts.Node[] {
  const file = entry.declarations.find(ts.isSourceFile);

  return file === undefined ? [] : nodesWithin(file, entry.sharedLines);
}

type GraphSides = Readonly<Record<Side, TargetSide>>;

function walkedEntry(
  change: SymbolChange,
  sides: GraphSides,
): { side: TargetSide; entry: SymbolEntry; names: ReadonlyMap<ts.Node, string> } | undefined {
  const removed = change.change === ChangeKind.removed;
  const side = sides[removed ? Side.base : Side.head];
  const path = removed ? (change.oldFilePath ?? change.symbol.filePath) : change.symbol.filePath;
  const file = side.sourceFile(path);

  if (file === undefined) {
    return undefined;
  }

  const { entries, names } = side.index(file);
  const entry = entries.find(
    (candidate) => candidate.qualifiedName === change.symbol.qualifiedName,
  );

  return entry === undefined ? undefined : { side, entry, names };
}

interface GraphContext {
  sides: GraphSides;
  found: Map<string, Edge>;
  changedKeys: ReadonlySet<string>;
}

function walkChange(change: SymbolChange, context: GraphContext): ChangeTypeInfo {
  const walked = walkedEntry(change, context.sides);
  const { symbol, oldFilePath } = change;
  const identity = {
    symbol,
    change: change.change,
    ...(oldFilePath !== undefined ? { oldFilePath } : {}),
  };

  if (walked === undefined) {
    return { ...identity, inputTypes: [], outputTypes: [], hasChangedTypes: false };
  }

  const walk: Walk = {
    side: walked.side,
    from: symbol,
    fromKey: symbolIdToKey(symbol),
    names: walked.names,
    found: context.found,
  };

  for (const root of walkRoots(walked.entry)) {
    visit(root, walk);
  }

  for (const root of sharedLineRoots(walked.entry)) {
    visit(root, { ...walk, names: new Map() });
  }

  return {
    ...identity,
    ...typeInfoOf(walked.entry, walked.side, {
      keys: context.changedKeys,
      repoId: symbol.repoId,
    }),
  };
}

function headPaths(files: readonly FileDiff[]): (path: string) => string {
  const renamed = new Map(
    files
      .filter((file) => file.status === FileDiffStatus.renamed)
      .map((file) => [file.oldPath, file.newPath]),
  );

  return (path) => renamed.get(path) ?? path;
}

function targetKey(edge: Edge): string {
  return edge.resolved ? symbolIdToKey(edge.to) : edge.toHint;
}

function compareEdges(left: Edge, right: Edge): number {
  return (
    compareCodePoints(symbolIdToKey(left.from), symbolIdToKey(right.from)) ||
    Number(right.resolved) - Number(left.resolved) ||
    compareCodePoints(targetKey(left), targetKey(right)) ||
    compareCodePoints(left.kind, right.kind) ||
    compareCodePoints(left.resolved ? '' : left.reason, right.resolved ? '' : right.reason)
  );
}

/**
 * Resolves the outgoing call, reference and type-usage edges of every
 * changed symbol. Targets in packages and lib files get no edge; targets
 * that can't be resolved statically get an unresolved edge with a reason.
 * Also reads each change's parameter and return annotations.
 * Yields between chunks of changes; rejects with the signal's reason once
 * `signal` is aborted.
 */
export async function buildChangeGraph(options: BuildChangeGraphOptions): Promise<ChangeGraph> {
  const { projects, files, changes, signal } = options;

  signal?.throwIfAborted();

  const sides: GraphSides = {
    base: new TargetSide(projects.base, headPaths(files)),
    head: new TargetSide(projects.head, (path) => path),
  };
  const context: GraphContext = {
    sides,
    found: new Map(),
    changedKeys: new Set(changes.map((change) => symbolIdToKey(change.symbol))),
  };
  const typeInfo: ChangeTypeInfo[] = [];

  for (let start = 0; start < changes.length; start += CHUNK_SIZE) {
    await nextTurn();
    signal?.throwIfAborted();

    for (const change of changes.slice(start, start + CHUNK_SIZE)) {
      typeInfo.push(walkChange(change, context));
    }
  }

  return {
    edges: [...context.found.values()].sort(compareEdges),
    contextSymbols: [],
    typeInfo,
  };
}
