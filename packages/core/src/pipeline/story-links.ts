import { symbolIdToKey, type SymbolChange, type SymbolId } from '../types/index.js';
import { compareCodePoints } from '../util/index.js';
import type { CallSite, ChangeGraph } from './build-change-graph.js';
import { symbolPairKey } from './graph-positions.js';
import { compareSourcePositions, FILE_START, type SourcePosition } from './line-span.js';
import { Side } from './side.js';

export interface StoryNode {
  key: string;
  symbol: SymbolId;
  changes: number[];
}

export interface StoryLink {
  target: string;
  via: SymbolId[];
}

export interface StoryLinks {
  nodes: ReadonlyMap<string, StoryNode>;
  order: readonly string[];
  links: ReadonlyMap<string, readonly StoryLink[]>;
  compareSymbols: (leftKey: string, rightKey: string) => number;
}

interface Hop {
  target: string;
  rank: number;
  position: SourcePosition;
}

interface FoundLink {
  target: string;
  hops: readonly Hop[];
}

const RANK_BY_SIDE: Readonly<Record<Side, number>> = { [Side.head]: 0, [Side.base]: 1 };
const UNPOSITIONED_RANK = 2;

function compareHopPositions(left: Hop, right: Hop): number {
  return left.rank - right.rank || compareSourcePositions(left.position, right.position);
}

function compareHops(left: Hop, right: Hop): number {
  return compareHopPositions(left, right) || compareCodePoints(left.target, right.target);
}

function compareHopSequences(
  left: readonly Hop[],
  right: readonly Hop[],
  compare: (leftHop: Hop, rightHop: Hop) => number,
): number {
  for (const [index, leftHop] of left.entries()) {
    const rightHop = right[index];

    if (rightHop === undefined) {
      return 1;
    }

    const result = compare(leftHop, rightHop);

    if (result !== 0) {
      return result;
    }
  }

  return left.length - right.length;
}

class LinkIndex {
  readonly symbols = new Map<string, SymbolId>();
  private readonly targets = new Map<string, Set<string>>();
  private readonly sites = new Map<string, CallSite>();
  private readonly hops = new Map<string, readonly Hop[]>();

  constructor(
    graph: ChangeGraph,
    readonly nodes: ReadonlyMap<string, StoryNode>,
  ) {
    for (const edge of [...graph.edges, ...graph.context.edges]) {
      if (edge.resolved) {
        const from = symbolIdToKey(edge.from);
        const to = symbolIdToKey(edge.to);

        this.symbols.set(from, edge.from);
        this.symbols.set(to, edge.to);
        this.targets.set(from, (this.targets.get(from) ?? new Set()).add(to));
      }
    }

    for (const site of graph.callSites) {
      this.sites.set(symbolPairKey(site.from, site.to), site);
    }
  }

  hopsFrom(key: string): readonly Hop[] {
    const cached = this.hops.get(key);

    if (cached !== undefined) {
      return cached;
    }

    const from = this.symbols.get(key);
    const hops = [...(this.targets.get(key) ?? [])]
      .map((target) => this.hop(from, target))
      .sort(compareHops);

    this.hops.set(key, hops);

    return hops;
  }

  private hop(from: SymbolId | undefined, target: string): Hop {
    const to = this.symbols.get(target);
    const site =
      from === undefined || to === undefined ? undefined : this.sites.get(symbolPairKey(from, to));

    return site === undefined
      ? { target, rank: UNPOSITIONED_RANK, position: FILE_START }
      : { target, rank: RANK_BY_SIDE[site.side], position: site };
  }
}

interface Search {
  index: LinkIndex;
  visited: Set<string>;
  found: FoundLink[];
}

function extend(path: readonly Hop[], from: string, search: Search): Hop[][] {
  const next: Hop[][] = [];

  for (const hop of search.index.hopsFrom(from)) {
    if (!search.visited.has(hop.target)) {
      search.visited.add(hop.target);

      if (search.index.nodes.has(hop.target)) {
        search.found.push({ target: hop.target, hops: [...path, hop] });
      } else {
        next.push([...path, hop]);
      }
    }
  }

  return next;
}

function linksFrom(source: string, index: LinkIndex): FoundLink[] {
  const search: Search = { index, visited: new Set([source]), found: [] };
  let frontier: Hop[][] = [[]];

  while (frontier.length > 0) {
    frontier = frontier.flatMap((path) => extend(path, path.at(-1)?.target ?? source, search));
  }

  return search.found;
}

function nodesOf(changes: readonly SymbolChange[]): Map<string, StoryNode> {
  const nodes = new Map<string, StoryNode>();

  for (const [index, change] of changes.entries()) {
    const key = symbolIdToKey(change.symbol);
    const node = nodes.get(key) ?? { key, symbol: change.symbol, changes: [] };

    node.changes.push(index);
    nodes.set(key, node);
  }

  return nodes;
}

function symbolComparator(
  nodes: ReadonlyMap<string, StoryNode>,
  graph: ChangeGraph,
): (leftKey: string, rightKey: string) => number {
  const declared = new Map(
    graph.declarations.map((declaration) => [symbolIdToKey(declaration.symbol), declaration]),
  );

  return (leftKey, rightKey) => {
    const left = nodes.get(leftKey)?.symbol;
    const right = nodes.get(rightKey)?.symbol;

    if (left === undefined || right === undefined) {
      return compareCodePoints(leftKey, rightKey);
    }

    return (
      compareCodePoints(left.repoId, right.repoId) ||
      compareCodePoints(left.filePath, right.filePath) ||
      compareSourcePositions(
        declared.get(leftKey) ?? FILE_START,
        declared.get(rightKey) ?? FILE_START,
      ) ||
      compareCodePoints(left.qualifiedName, right.qualifiedName)
    );
  };
}

export function storyLinks(changes: readonly SymbolChange[], graph: ChangeGraph): StoryLinks {
  const nodes = nodesOf(changes);
  const compareSymbols = symbolComparator(nodes, graph);
  const index = new LinkIndex(graph, nodes);
  const order = [...nodes.keys()].sort(compareSymbols);
  const links = new Map(
    order.map((key): [string, StoryLink[]] => [
      key,
      linksFrom(key, index)
        .sort(
          (left, right) =>
            compareHopSequences(left.hops, right.hops, compareHopPositions) ||
            compareSymbols(left.target, right.target),
        )
        .map((found) => ({
          target: found.target,
          via: found.hops.slice(0, -1).flatMap((hop) => index.symbols.get(hop.target) ?? []),
        })),
    ]),
  );

  return { nodes, order, links, compareSymbols };
}
