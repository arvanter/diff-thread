import { ts } from 'ts-morph';
import {
  EdgeKind,
  symbolIdToKey,
  type Edge,
  type SymbolId,
  type UnresolvedReason,
  type SourcePosition,
} from '../types/index.js';
import { compareCodePoints } from '../util/index.js';
import { calleeHint, flatText, patternKeyHint } from './edge-hints.js';
import {
  calleeTargets,
  dynamicKeyTarget,
  inheritedConstructorTargets,
  isLiteralKey,
  isShorthandBinding,
  outermostWrapper,
  referenceTargets,
  typeTarget,
  type Target,
  type TargetSide,
  type ValueName,
} from './edge-targets.js';
import { extendingClass } from './inherited-constructor.js';
import type { LinkedResource } from './resource-owners.js';
import { compareSourcePositions, sourceRangeOf, type SourceRange } from './line-span.js';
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
  uses: Map<string, SourceRange[]>;
}

interface WalkResult {
  edges: readonly Edge[];
  uses: ReadonlyMap<string, readonly SourceRange[]>;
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
  const uses = walk.uses.get(key) ?? [];

  uses.push(sourceRangeOf(found.at));
  walk.found.set(key, edge);
  walk.uses.set(key, uses);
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

  const at =
    ts.isPropertyAccessExpression(callee) && callee.name.text !== '' ? callee.name : callee;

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
    at: typeName,
  });
};

function isNameChain(expression: ts.Expression): boolean {
  let current = expression;

  while (ts.isPropertyAccessExpression(current)) {
    current = current.expression;
  }

  return ts.isIdentifier(current);
}

function inheritingClass(
  entry: ts.ExpressionWithTypeArguments,
): ts.ClassLikeDeclaration | undefined {
  const { parent } = entry;

  return ts.isHeritageClause(parent) && parent.types[0] === entry
    ? extendingClass(parent)
    : undefined;
}

const visitHeritageEntry: Visitor = (node, walk) => {
  const entry = node as ts.ExpressionWithTypeArguments;
  const { expression, parent } = entry;
  const extending = inheritingClass(entry);

  if (ts.isHeritageClause(parent) && isNameChain(expression)) {
    record(walk, EdgeKind.typeUsage, {
      target: typeTarget(walk.side, expression, walk.from.repoId),
      hint: flatText(expression),
      at: expression,
    });
  }

  if (extending === undefined) {
    return;
  }

  for (const target of inheritedConstructorTargets(walk.side, extending, walk.from.repoId)) {
    record(walk, EdgeKind.call, { target, hint: `extends ${calleeHint(expression)}`, at: node });
  }
};

function isCallee(node: ts.Node): boolean {
  const callee = outermostWrapper(node);
  const { parent } = callee;

  return (
    ((ts.isCallExpression(parent) || ts.isNewExpression(parent)) && parent.expression === callee) ||
    (ts.isTaggedTemplateExpression(parent) && parent.tag === callee)
  );
}

function isHeritageEntry(node: ts.Node): boolean {
  return ts.isExpressionWithTypeArguments(node) && ts.isHeritageClause(node.parent);
}

function isTypeofName(identifier: ts.Node): boolean {
  const { parent } = identifier;

  return (
    ts.isQualifiedName(parent) && parent.right === identifier && ts.isTypeQueryNode(parent.parent)
  );
}

function isNonValueParent(parent: ts.Node): boolean {
  return (
    ts.isTypeReferenceNode(parent) ||
    ts.isQualifiedName(parent) ||
    isHeritageEntry(parent) ||
    ts.isImportSpecifier(parent) ||
    ts.isExportSpecifier(parent) ||
    ts.isImportClause(parent)
  );
}

function isReferencePosition(identifier: ts.Identifier | ts.PrivateIdentifier): boolean {
  const { parent } = identifier;

  if (isTypeofName(identifier)) {
    return true;
  }

  if (isCallee(identifier) || isNonValueParent(parent)) {
    return false;
  }

  if (ts.isPropertyAccessExpression(parent) && parent.name === identifier) {
    return !isCallee(parent) && !isHeritageEntry(parent.parent);
  }

  if (ts.isShorthandPropertyAssignment(parent) || isShorthandBinding(identifier)) {
    return true;
  }

  return !('name' in parent && parent.name === identifier);
}

function recordUse(walk: Walk, name: ValueName): void {
  for (const target of referenceTargets(walk.side, name, walk.from.repoId)) {
    record(walk, EdgeKind.reference, { target, hint: flatText(name), at: name });
  }
}

const visitName: Visitor = (node, walk) => {
  const name = node as ts.Identifier | ts.PrivateIdentifier;

  if (isReferencePosition(name)) {
    recordUse(walk, name);
  }
};

const visitElementAccess: Visitor = (node, walk) => {
  const access = node as ts.ElementAccessExpression;
  const { argumentExpression: key, expression: receiver } = access;

  if (isCallee(access)) {
    return;
  }

  if (isLiteralKey(key)) {
    recordUse(walk, key);

    return;
  }

  record(walk, EdgeKind.reference, {
    target: dynamicKeyTarget(walk.side, receiver),
    hint: calleeHint(access),
    at: key,
  });
};

function declaredSource(pattern: ts.BindingPattern): ts.Expression | undefined {
  return ts.isVariableDeclaration(pattern.parent) ? pattern.parent.initializer : undefined;
}

const visitBindingElement: Visitor = (node, walk) => {
  const { propertyName, parent } = node as ts.BindingElement;

  if (propertyName === undefined || ts.isIdentifier(propertyName)) {
    return;
  }

  const key = ts.isComputedPropertyName(propertyName) ? propertyName.expression : propertyName;

  if (isLiteralKey(key)) {
    recordUse(walk, key);
  } else if (ts.isComputedPropertyName(propertyName)) {
    record(walk, EdgeKind.reference, {
      target: dynamicKeyTarget(walk.side, parent),
      hint: patternKeyHint(declaredSource(parent), propertyName),
      at: propertyName,
    });
  }
};

function assignedSource(pattern: ts.ObjectLiteralExpression): ts.Expression | undefined {
  const { parent } = pattern;

  return ts.isBinaryExpression(parent) &&
    parent.left === pattern &&
    parent.operatorToken.kind === ts.SyntaxKind.EqualsToken
    ? parent.right
    : undefined;
}

const visitPropertyAssignment: Visitor = (node, walk) => {
  const { name, parent } = node as ts.PropertyAssignment;
  const source = assignedSource(parent);

  if (source === undefined || !ts.isComputedPropertyName(name) || isLiteralKey(name.expression)) {
    return;
  }

  record(walk, EdgeKind.reference, {
    target: dynamicKeyTarget(walk.side, source),
    hint: patternKeyHint(source, name),
    at: name,
  });
};

const VISITORS: ReadonlyMap<ts.SyntaxKind, Visitor> = new Map([
  [ts.SyntaxKind.CallExpression, visitCall],
  [ts.SyntaxKind.NewExpression, visitNew],
  [ts.SyntaxKind.TaggedTemplateExpression, visitTaggedTemplate],
  [ts.SyntaxKind.TypeReference, visitTypeReference],
  [ts.SyntaxKind.ExpressionWithTypeArguments, visitHeritageEntry],
  [ts.SyntaxKind.Identifier, visitName],
  [ts.SyntaxKind.PrivateIdentifier, visitName],
  [ts.SyntaxKind.ElementAccessExpression, visitElementAccess],
  [ts.SyntaxKind.BindingElement, visitBindingElement],
  [ts.SyntaxKind.PropertyAssignment, visitPropertyAssignment],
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
    return { edges: [], uses: new Map() };
  }

  const walk: Walk = {
    side,
    from: symbol,
    names: side.index(file).names,
    found: new Map(),
    uses: new Map(),
  };

  for (const root of walkRoots(entry)) {
    visit(root, walk);
  }

  for (const root of sharedLineRoots(entry)) {
    visit(root, { ...walk, names: new Map() });
  }

  return { edges: [...walk.found.values()].sort(compareEdges), uses: walk.uses };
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

export function ensureWalked(side: TargetSide, symbol: SymbolId): void {
  const entry = side.entryOf(symbol);

  if (entry !== undefined) {
    walkSymbol({ side, symbol, entry });
  }
}

/** The places the walk of `edge.from` on `side` made `edge`, in walk order; none if it wasn't walked there. */
export function recordedUses(side: TargetSide, edge: Edge): readonly SourceRange[] {
  return walksBySide.get(side)?.get(symbolIdToKey(edge.from))?.uses.get(edgeKey(edge)) ?? [];
}

export function edgePosition(side: TargetSide, edge: Edge): SourcePosition | undefined {
  let earliest: SourcePosition | undefined;

  for (const { start } of recordedUses(side, edge)) {
    if (earliest === undefined || compareSourcePositions(start, earliest) < 0) {
      earliest = start;
    }
  }

  return earliest;
}
