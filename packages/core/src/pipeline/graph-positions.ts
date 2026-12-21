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
import type { TemplateLinks } from './template-edges.js';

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

export function sortedUniqueUses(uses: readonly SourceRange[]): SourceRange[] {
  const sorted = [...uses].sort(compareRanges);

  return sorted.filter((use, index) => {
    const previous = sorted[index - 1];

    return previous === undefined || compareRanges(previous, use) !== 0;
  });
}

function usesOf(edge: Edge, sides: PositionSides): EdgeUse[] {
  const side = useSide(edge, sides);

  return sortedUniqueUses(recordedUses(sides[side], edge)).map((range) => ({ side, ...range }));
}

export function edgeUsesOf(edges: readonly Edge[], sides: PositionSides): EdgeUses[] {
  return uniqueSortedEdges(edges).flatMap((edge) => {
    const uses = usesOf(edge, sides);

    return uses.length === 0 ? [] : [{ edge, uses }];
  });
}
