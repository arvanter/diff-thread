import { ts } from 'ts-morph';
import {
  EdgeKind,
  symbolIdToKey,
  type Edge,
  type SymbolId,
  type UnresolvedReason,
} from '../types/index.js';
import { compareCodePoints } from '../util/index.js';
import { calleeHint, flatText } from './edge-hints.js';
import {
  calleeTargets,
  referenceTarget,
  typeTarget,
  type Target,
  type TargetSide,
} from './edge-targets.js';
import type { LinkedResource } from './resource-owners.js';
import { compareSourcePositions, sourcePositionOf, type SourcePosition } from './line-span.js';
import type { Span, SymbolEntry } from './symbol-index.js';

export interface LocatedSymbol {
  side: TargetSide;
  symbol: SymbolId;
  entry: SymbolEntry;
}

export interface LocatedTemplate {
  side: TargetSide;
  symbol: SymbolId;
  resource: LinkedResource;
}

export type Located = LocatedSymbol | LocatedTemplate;

export function isTemplate(located: Located): located is LocatedTemplate {
  return 'resource' in located;
}

interface Walk {
  side: TargetSide;
  from: SymbolId;
  names: ReadonlyMap<ts.Node, string>;
  found: Map<string, Edge>;
  positions: Map<string, SourcePosition>;
}

interface WalkResult {
  edges: readonly Edge[];
  positions: ReadonlyMap<string, SourcePosition>;
}

type Visitor = (node: ts.Node, walk: Walk) => void;

const walksBySide = new WeakMap<TargetSide, Map<string, WalkResult>>();

function targetKey(edge: Edge): string {
  return edge.resolved ? symbolIdToKey(edge.to) : edge.toHint;
}

export function edgeKey(edge: Edge): string {
  const fromKey = symbolIdToKey(edge.from);

  return edge.resolved
    ? [fromKey, 'resolved', targetKey(edge), edge.kind].join('\n')
    : [fromKey, 'unresolved', edge.toHint, edge.kind, edge.reason].join('\n');
}

/** One edge per `edgeKey`, sorted with `compareEdges`. */
export function uniqueSortedEdges(edges: readonly Edge[]): Edge[] {
  return [...new Map(edges.map((edge) => [edgeKey(edge), edge])).values()].sort(compareEdges);
}

export function compareEdges(left: Edge, right: Edge): number {
  return (
    compareCodePoints(symbolIdToKey(left.from), symbolIdToKey(right.from)) ||
    Number(right.resolved) - Number(left.resolved) ||
    compareCodePoints(targetKey(left), targetKey(right)) ||
    compareCodePoints(left.kind, right.kind) ||
    compareCodePoints(left.resolved ? '' : left.reason, right.resolved ? '' : right.reason)
  );
}

function unresolvedEdge(
  from: SymbolId,
  { hint, kind, reason }: { hint: string; kind: EdgeKind; reason: UnresolvedReason },
): Edge {
  return { resolved: false, from, toHint: hint, kind, reason };
}

/** The edge from `from` to a classified target; none for an external target or one to `from` itself. */
export function targetEdge(
  from: SymbolId,
  found: { kind: EdgeKind; target: Target; hint: string },
): Edge | undefined {
  const { target, kind } = found;

  if ('to' in target) {
    return symbolIdToKey(target.to) === symbolIdToKey(from)
      ? undefined
      : { resolved: true, from, to: target.to, kind };
  }

  return 'reason' in target
    ? unresolvedEdge(from, { hint: found.hint, kind, reason: target.reason })
    : undefined;
}

function record(
  walk: Walk,
  kind: EdgeKind,
  found: { target: Target; hint: string; at: ts.Node },
): void {
  const edge = targetEdge(walk.from, { kind, target: found.target, hint: found.hint });

  if (edge === undefined) {
    return;
  }

  const key = edgeKey(edge);
  const position = sourcePositionOf(found.at);
  const earlier = walk.positions.get(key);

  walk.found.set(key, edge);

  if (earlier === undefined || compareSourcePositions(position, earlier) < 0) {
    walk.positions.set(key, position);
  }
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

  const at = ts.isPropertyAccessExpression(callee) ? callee.name : callee;

  for (const target of calleeTargets(walk.side, callee, walk.from.repoId)) {
    record(walk, EdgeKind.call, { target, hint, at });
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
    at: reference,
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
      at: node,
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
      at: identifier,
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

function walkUncached({ side, symbol, entry }: LocatedSymbol): WalkResult {
  const file = entry.declarations[0]?.getSourceFile();

  if (file === undefined) {
    return { edges: [], positions: new Map() };
  }

  const walk: Walk = {
    side,
    from: symbol,
    names: side.index(file).names,
    found: new Map(),
    positions: new Map(),
  };

  for (const root of walkRoots(entry)) {
    visit(root, walk);
  }

  for (const root of sharedLineRoots(entry)) {
    visit(root, { ...walk, names: new Map() });
  }

  return { edges: [...walk.found.values()].sort(compareEdges), positions: walk.positions };
}

export function walkSymbol(located: LocatedSymbol): readonly Edge[] {
  let walks = walksBySide.get(located.side);

  if (walks === undefined) {
    walks = new Map();
    walksBySide.set(located.side, walks);
  }

  const key = symbolIdToKey(located.symbol);
  const cached = walks.get(key);

  if (cached !== undefined) {
    return cached.edges;
  }

  const walked = walkUncached(located);

  walks.set(key, walked);

  return walked.edges;
}

export function edgePosition(side: TargetSide, edge: Edge): SourcePosition | undefined {
  return walksBySide.get(side)?.get(symbolIdToKey(edge.from))?.positions.get(edgeKey(edge));
}
