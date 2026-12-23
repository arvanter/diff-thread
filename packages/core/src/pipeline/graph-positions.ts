import {
  symbolIdToKey,
  Side,
  type Edge,
  type EdgeUse,
  type EdgeUses,
  type SymbolId,
  type SourcePosition,
} from '../types/index.js';
import { compareCodePoints } from '../util/index.js';
import type { TargetSide } from './edge-targets.js';
import {
  compareSourcePositions,
  FILE_START,
  sourcePositionOf,
  type SourceRange,
} from './line-span.js';
import { nameKey } from './resource-owners.js';
import { firstDeclaration, MODULE_SYMBOL } from './symbol-index.js';
import {
  edgePosition,
  ensureWalked,
  isTemplate,
  recordedUses,
  uniqueSortedEdges,
  type Located,
  type LocatedSymbol,
} from './symbol-walk.js';
import type { TemplateLinks, TemplateUse } from './template-edges.js';

export interface DeclarationPosition extends SourcePosition {
  symbol: SymbolId;
}

export interface CallSite extends SourcePosition {
  from: SymbolId;
  to: SymbolId;
  side: Side;
}

export interface HomedSymbol {
  symbol: SymbolId;
  located: readonly Located[];
}

type PositionSides = Readonly<Record<Side, TargetSide>>;

function positionOfSymbol(home: LocatedSymbol | undefined): SourcePosition {
  const declaration = home === undefined ? undefined : firstDeclaration(home.entry);

  if (declaration === undefined || home?.symbol.qualifiedName === MODULE_SYMBOL) {
    return FILE_START;
  }

  return sourcePositionOf(declaration);
}

export function positionOfHome(
  home: Located | undefined,
  templates: TemplateLinks,
): SourcePosition {
  return home !== undefined && isTemplate(home)
    ? positionOfSymbol(templates.ownerOf(home))
    : positionOfSymbol(home);
}

export function homeOf(homed: HomedSymbol, sides: PositionSides): Located | undefined {
  return homed.located.find((located) => located.side === sides.head) ?? homed.located[0];
}

export function compareDeclarations(left: DeclarationPosition, right: DeclarationPosition): number {
  return (
    compareCodePoints(left.symbol.repoId, right.symbol.repoId) ||
    compareCodePoints(left.symbol.filePath, right.symbol.filePath) ||
    compareSourcePositions(left, right) ||
    compareCodePoints(left.symbol.qualifiedName, right.symbol.qualifiedName)
  );
}

export function declarationPositions(
  changed: readonly HomedSymbol[],
  sides: PositionSides,
  templates: TemplateLinks,
): DeclarationPosition[] {
  return changed
    .map((homed) => ({
      symbol: homed.symbol,
      ...positionOfHome(homeOf(homed, sides), templates),
    }))
    .sort((left, right) =>
      compareCodePoints(symbolIdToKey(left.symbol), symbolIdToKey(right.symbol)),
    );
}

function useSide(edge: Edge, sides: PositionSides): Side {
  ensureWalked(sides.head, edge.from);

  return recordedUses(sides.head, edge).length > 0 ? Side.head : Side.base;
}

function siteOf(edge: Edge & { resolved: true }, sides: PositionSides): CallSite | undefined {
  const side = useSide(edge, sides);
  const found = edgePosition(sides[side], edge);

  return found === undefined ? undefined : { from: edge.from, to: edge.to, side, ...found };
}

function isEarlier(site: CallSite, than: CallSite): boolean {
  if (site.side !== than.side) {
    return site.side === Side.head;
  }

  return compareSourcePositions(site, than) < 0;
}

export function symbolPairKey(from: SymbolId, to: SymbolId): string {
  return `${symbolIdToKey(from)}\n${symbolIdToKey(to)}`;
}

export function callSites(edges: readonly Edge[], sides: PositionSides): CallSite[] {
  const sites = new Map<string, CallSite>();

  for (const edge of edges) {
    const site = edge.resolved ? siteOf(edge, sides) : undefined;

    if (site === undefined) {
      continue;
    }

    const key = symbolPairKey(site.from, site.to);
    const earlier = sites.get(key);

    if (earlier === undefined || isEarlier(site, earlier)) {
      sites.set(key, site);
    }
  }

  return [...sites.values()].sort(
    (left, right) =>
      compareCodePoints(symbolIdToKey(left.from), symbolIdToKey(right.from)) ||
      compareCodePoints(symbolIdToKey(left.to), symbolIdToKey(right.to)),
  );
}

function compareRanges(left: SourceRange, right: SourceRange): number {
  return (
    compareSourcePositions(left.start, right.start) || compareSourcePositions(left.end, right.end)
  );
}

function compareUses(left: TemplateUse, right: TemplateUse): number {
  return (
    compareCodePoints(left.filePath ?? '', right.filePath ?? '') ||
    compareRanges(left, right) ||
    Number(left.exact === false) - Number(right.exact === false)
  );
}

export function sortedUniqueUses<Use extends TemplateUse>(uses: readonly Use[]): Use[] {
  const sorted = [...uses].sort(compareUses);

  return sorted.filter((use, index) => {
    const previous = sorted[index - 1];

    return previous === undefined || compareUses(previous, use) !== 0;
  });
}

interface UseSources {
  sides: PositionSides;
  templates: TemplateLinks;
}

function usesOn(side: Side, edge: Edge, sources: UseSources): EdgeUse[] {
  const target = sources.sides[side];

  ensureWalked(target, edge.from);
  sources.templates.ensureWalked(target, edge.from);

  const found: TemplateUse[] = [
    ...recordedUses(target, edge),
    ...sources.templates.recordedUses(target, edge),
  ];

  return sortedUniqueUses(found).map((use) => ({ side, ...use }));
}

function describeEdge(edge: Edge): string {
  const from = nameKey(edge.from);

  return edge.resolved
    ? `${from} ${edge.kind} ${nameKey(edge.to)}`
    : `${from} ${edge.kind} ? ${edge.toHint} (${edge.reason})`;
}

function usesOf(edge: Edge, sources: UseSources): EdgeUse[] {
  const head = usesOn(Side.head, edge, sources);
  const uses = head.length > 0 ? head : usesOn(Side.base, edge, sources);

  if (uses.length === 0 && !sources.templates.isSharedBackLink(edge)) {
    throw new Error(
      `edgeUsesOf: ${describeEdge(edge)} has no use on either side and is not a shared file's link back to a class (pipeline bug)`,
    );
  }

  return uses;
}

export function edgeUsesOf(
  edges: readonly Edge[],
  sides: PositionSides,
  templates: TemplateLinks,
): EdgeUses[] {
  return uniqueSortedEdges(edges).map((edge) => ({
    edge,
    uses: usesOf(edge, { sides, templates }),
  }));
}
