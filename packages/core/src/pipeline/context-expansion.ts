import { ts } from 'ts-morph';
import {
  EdgeKind,
  FrontierReason,
  SymbolKind,
  symbolIdToKey,
  type ContextSymbol,
  type Edge,
  type FrontierEntry,
  type SymbolId,
  type Side,
} from '../types/index.js';
import { compareCodePoints } from '../util/index.js';
import type { TargetSide } from './edge-targets.js';
import { homeOf, positionOfHome } from './graph-positions.js';
import { nextTurn } from './next-turn.js';
import { callersOf, isSearchable, type Caller } from './reference-search.js';
import {
  compareEdges,
  edgeKey,
  isTemplate,
  uniqueSortedEdges,
  walkSymbol,
  type Located,
} from './symbol-walk.js';
import type { TemplateLinks } from './template-edges.js';

export const CALLER_CAP = 5;
export const TOTAL_CAP = 200;

const OUTGOING_DEPTH = 3;
const INCOMING_DEPTH = 2;

const Direction = { outgoing: 'outgoing', incoming: 'incoming' } as const;

type Direction = (typeof Direction)[keyof typeof Direction];

const EXPANDING_KINDS: ReadonlySet<EdgeKind> = new Set([EdgeKind.call, EdgeKind.reference]);

export type ExpansionSides = Readonly<Record<Side, TargetSide>>;

export interface Seed {
  symbol: SymbolId;
  located: Located[];
  signatureChanged: boolean;
}

export interface ExpansionOptions {
  sides: ExpansionSides;
  seeds: ReadonlyMap<string, Seed>;
  templates: TemplateLinks;
  signal?: AbortSignal;
}

export interface DirectCallers {
  symbol: SymbolId;
  callers: SymbolId[];
}

export interface Expanded {
  edges: Edge[];
  symbols: ContextSymbol[];
  frontier: FrontierEntry[];
  directCallers: DirectCallers[];
}

interface Unit {
  key: string;
  located: Located[];
}

interface ContextNode {
  symbol: SymbolId;
  home: Located | undefined;
  distance: Partial<Record<Direction, number>>;
  expands: Partial<Record<Direction, boolean>>;
}

interface Proposal {
  symbol: SymbolId;
  foundOn: Set<TargetSide>;
  kinds: Record<Direction, Set<EdgeKind>>;
  proposers: Set<string>;
}

function byKey<T extends { key: string }>(left: T, right: T): number {
  return compareCodePoints(left.key, right.key);
}

function mergeCallers(found: readonly Caller[]): Caller[] {
  const merged = new Map<string, Caller>();

  for (const caller of found) {
    const existing = merged.get(caller.key);

    if (existing === undefined) {
      merged.set(caller.key, { ...caller, edges: [...caller.edges] });
      continue;
    }

    const keys = new Set(existing.edges.map(edgeKey));

    existing.edges.push(...caller.edges.filter((edge) => !keys.has(edgeKey(edge))));
  }

  return [...merged.values()].sort(byKey);
}

function holdsClass(declaration: ts.Node): boolean {
  let value = ts.isVariableDeclaration(declaration) ? declaration.initializer : undefined;

  while (value !== undefined && ts.isParenthesizedExpression(value)) {
    value = value.expression;
  }

  return value !== undefined && ts.isClassExpression(value);
}

class Expansion {
  readonly nodes = new Map<string, ContextNode>();
  readonly walked = new Map<string, readonly Edge[]>();
  readonly searches = new Map<string, Caller[]>();
  readonly frontier = new Map<string, Set<FrontierReason>>();

  constructor(private readonly options: ExpansionOptions) {}

  isChanged(key: string): boolean {
    return this.options.seeds.has(key);
  }

  walk(located: Located): readonly Edge[] {
    const { templates } = this.options;

    return isTemplate(located)
      ? templates.outgoing(located)
      : uniqueSortedEdges([...walkSymbol(located), ...templates.outgoing(located)]);
  }

  isSearchableUnit(unit: Unit): boolean {
    return unit.located.some((located) => this.isSearchableLocated(located));
  }

  isUnsearchedIncoming(key: string): boolean {
    const node = this.nodes.get(key);

    return (
      node?.home !== undefined &&
      node.distance.incoming !== undefined &&
      !this.isChanged(key) &&
      !this.searches.has(key) &&
      !this.frontier.has(key) &&
      this.isSearchableLocated(node.home)
    );
  }

  isClass(key: string): boolean {
    const home = this.nodes.get(key)?.home;

    return (
      home !== undefined &&
      !isTemplate(home) &&
      (home.entry.kind === SymbolKind.class || home.entry.declarations.some(holdsClass))
    );
  }

  private isSearchableLocated(located: Located): boolean {
    return isTemplate(located)
      ? this.options.templates.isSearchable(located)
      : isSearchable(located.entry);
  }

  private async findCallers(located: Located): Promise<Caller[]> {
    if (!this.isSearchableLocated(located)) {
      return [];
    }

    const viaCode = isTemplate(located) ? [] : await callersOf(located, () => this.yieldTurn());

    return [...viaCode, ...this.options.templates.callers(located)];
  }

  private async yieldTurn(): Promise<void> {
    await nextTurn();
    this.options.signal?.throwIfAborted();
  }

  markFrontier(key: string, reason: FrontierReason): void {
    const reasons = this.frontier.get(key) ?? new Set<FrontierReason>();

    reasons.add(reason);
    this.frontier.set(key, reasons);
  }

  homeOf(proposal: Proposal): Located | undefined {
    const { head, base } = this.options.sides;
    const { symbol, foundOn } = proposal;

    return (
      this.locateOn(head, symbol) ?? (foundOn.has(base) ? this.locateOn(base, symbol) : undefined)
    );
  }

  private locateOn(side: TargetSide, symbol: SymbolId): Located | undefined {
    const entry = side.entryOf(symbol);

    return entry === undefined
      ? this.options.templates.locate(symbol, side)
      : { side, symbol, entry };
  }

  private propose(
    proposals: Map<string, Proposal>,
    direction: Direction,
    arrival: { symbol: SymbolId; kind: EdgeKind; proposer: string; foundOn: TargetSide },
  ): void {
    const key = symbolIdToKey(arrival.symbol);

    if (this.isChanged(key)) {
      return;
    }

    let proposal = proposals.get(key);

    if (proposal === undefined) {
      proposal = {
        symbol: arrival.symbol,
        foundOn: new Set(),
        kinds: { outgoing: new Set(), incoming: new Set() },
        proposers: new Set(),
      };
      proposals.set(key, proposal);
    }

    proposal.foundOn.add(arrival.foundOn);
    proposal.kinds[direction].add(arrival.kind);
    proposal.proposers.add(arrival.proposer);
  }

  async proposeOutgoing(units: readonly Unit[], proposals: Map<string, Proposal>): Promise<void> {
    for (const unit of units) {
      await this.yieldTurn();
      this.walked.set(
        unit.key,
        unit.located.flatMap((located) => this.proposeTargets(proposals, unit.key, located)),
      );
    }
  }

  private proposeTargets(
    proposals: Map<string, Proposal>,
    proposer: string,
    located: Located,
  ): readonly Edge[] {
    const edges = this.walk(located);

    for (const edge of edges) {
      if (edge.resolved) {
        this.propose(proposals, Direction.outgoing, {
          symbol: edge.to,
          kind: edge.kind,
          proposer,
          foundOn: located.side,
        });
      }
    }

    return edges;
  }

  async proposeIncoming(
    units: readonly Unit[],
    level: number,
    proposals: Map<string, Proposal>,
  ): Promise<void> {
    if (level > 1 && this.nodes.size >= TOTAL_CAP) {
      for (const unit of units.filter((candidate) => this.isSearchableUnit(candidate))) {
        this.markFrontier(unit.key, FrontierReason.totalCap);
      }

      return;
    }

    for (const unit of units) {
      await this.yieldTurn();

      const found: Caller[] = [];

      for (const located of unit.located) {
        found.push(...(await this.findCallers(located)));
      }

      const callers = mergeCallers(found);
      const shown = callers.filter((caller) => !this.isChanged(caller.key)).slice(0, CALLER_CAP);

      this.searches.set(unit.key, callers);

      for (const { caller, edges } of shown) {
        for (const edge of edges) {
          this.propose(proposals, Direction.incoming, {
            symbol: caller.symbol,
            kind: edge.kind,
            proposer: unit.key,
            foundOn: caller.side,
          });
        }
      }
    }
  }

  admit(proposals: ReadonlyMap<string, Proposal>, level: number): void {
    for (const key of [...proposals.keys()].sort(compareCodePoints)) {
      const proposal = proposals.get(key);
      const existing = this.nodes.get(key);

      if (proposal === undefined) {
        continue;
      }

      if (existing === undefined && level > 1 && this.nodes.size >= TOTAL_CAP) {
        for (const proposer of proposal.proposers) {
          this.markFrontier(proposer, FrontierReason.totalCap);
        }

        continue;
      }

      const node = existing ?? {
        symbol: proposal.symbol,
        home: this.homeOf(proposal),
        distance: {},
        expands: {},
      };

      this.nodes.set(key, node);
      this.arrive(node, proposal, level);
    }
  }

  private arrive(node: ContextNode, proposal: Proposal, level: number): void {
    for (const direction of [Direction.outgoing, Direction.incoming]) {
      const kinds = proposal.kinds[direction];

      if (kinds.size > 0 && node.distance[direction] === undefined) {
        node.distance[direction] = level;
        node.expands[direction] = [...kinds].some((kind) => EXPANDING_KINDS.has(kind));
      }
    }
  }

  unitsAt(direction: Direction, level: number): Unit[] {
    return [...this.nodes.entries()]
      .filter(([, node]) => node.distance[direction] === level && node.expands[direction] === true)
      .map(([key, node]) => ({ key, located: node.home === undefined ? [] : [node.home] }))
      .sort(byKey);
  }

  async markDepthLimits(): Promise<void> {
    for (const unit of this.unitsAt(Direction.outgoing, OUTGOING_DEPTH)) {
      await this.yieldTurn();

      const edges = unit.located.flatMap((located) => this.walk(located));

      this.walked.set(unit.key, edges);

      if (edges.some((edge) => edge.resolved && !this.isLoaded(symbolIdToKey(edge.to)))) {
        this.markFrontier(unit.key, FrontierReason.depthLimit);
      }
    }

    for (const unit of this.unitsAt(Direction.incoming, INCOMING_DEPTH).filter((candidate) =>
      this.isSearchableUnit(candidate),
    )) {
      this.markFrontier(unit.key, FrontierReason.depthLimit);
    }
  }

  isLoaded(key: string): boolean {
    return this.isChanged(key) || this.nodes.has(key);
  }
}

async function expandLevels(expansion: Expansion, seedUnits: readonly Unit[]): Promise<void> {
  let outgoing = seedUnits;
  let incoming = seedUnits;

  for (let level = 1; level <= OUTGOING_DEPTH; level += 1) {
    const proposals = new Map<string, Proposal>();

    await expansion.proposeOutgoing(outgoing, proposals);

    if (level <= INCOMING_DEPTH) {
      await expansion.proposeIncoming(incoming, level, proposals);
    }

    expansion.admit(proposals, level);
    outgoing = expansion.unitsAt(Direction.outgoing, level);
    incoming = expansion.unitsAt(Direction.incoming, level);
  }

  await expansion.markDepthLimits();
}

function emittedEdges(expansion: Expansion): { edges: Edge[]; incoming: Map<string, Edge[]> } {
  const emitted = new Map<string, Edge>();
  const incoming = new Map<string, Edge[]>();

  for (const [key, edges] of expansion.walked) {
    for (const edge of edges) {
      const keep = edge.resolved
        ? expansion.isLoaded(symbolIdToKey(edge.to))
        : expansion.isChanged(key);

      if (keep) {
        emitted.set(edgeKey(edge), edge);
      }
    }
  }

  for (const [key, callers] of expansion.searches) {
    const shown = callers.filter((caller) => expansion.isLoaded(caller.key));
    const edges = shown.flatMap((caller) => caller.edges);

    incoming.set(key, edges);

    for (const edge of edges) {
      emitted.set(edgeKey(edge), edge);
    }
  }

  return { edges: [...emitted.values()].sort(compareEdges), incoming };
}

function markUnsearchedCallers(
  expansion: Expansion,
  incoming: ReadonlyMap<string, readonly Edge[]>,
): void {
  for (const edges of incoming.values()) {
    for (const edge of edges) {
      const key = symbolIdToKey(edge.from);

      if (EXPANDING_KINDS.has(edge.kind) && expansion.isUnsearchedIncoming(key)) {
        expansion.markFrontier(key, FrontierReason.depthLimit);
      }
    }
  }
}

function markHiddenCallers(expansion: Expansion): Map<string, number> {
  const hidden = new Map<string, number>();

  for (const [key, callers] of expansion.searches) {
    const count = callers
      .filter((caller) => !expansion.isChanged(caller.key))
      .slice(CALLER_CAP)
      .filter((caller) => !expansion.isLoaded(caller.key)).length;

    if (count > 0) {
      hidden.set(key, count);
      expansion.markFrontier(key, FrontierReason.callerCap);
    }
  }

  return hidden;
}

function addUnchangedCallers(
  expansion: Expansion,
  edges: readonly Edge[],
  affected: Set<string>,
): string[] {
  const expanding: string[] = [];

  for (const edge of edges) {
    const key = symbolIdToKey(edge.from);

    if (!expansion.isChanged(key)) {
      affected.add(key);

      if (EXPANDING_KINDS.has(edge.kind)) {
        expanding.push(key);
      }
    }
  }

  return expanding;
}

function isConstructor(seed: Seed): boolean {
  return seed.located.some(
    (located) =>
      !isTemplate(located) && located.entry.declarations.some(ts.isConstructorDeclaration),
  );
}

function affectedKeys(
  expansion: Expansion,
  seeds: ReadonlyMap<string, Seed>,
  incoming: ReadonlyMap<string, readonly Edge[]>,
): Set<string> {
  const affected = new Set<string>();

  for (const [key, seed] of seeds) {
    if (!seed.signatureChanged) {
      continue;
    }

    const throughClass = isConstructor(seed);

    for (const caller of addUnchangedCallers(expansion, incoming.get(key) ?? [], affected)) {
      const edges = incoming.get(caller) ?? [];
      const creating = throughClass && expansion.isClass(caller);

      addUnchangedCallers(
        expansion,
        creating ? edges.filter((edge) => edge.kind === EdgeKind.call) : edges,
        affected,
      );
    }
  }

  return affected;
}

function contextSymbols(
  expansion: Expansion,
  affected: ReadonlySet<string>,
  templates: TemplateLinks,
): ContextSymbol[] {
  return [...expansion.nodes.entries()]
    .sort(([left], [right]) => compareCodePoints(left, right))
    .map(([key, node]) => ({
      symbol: node.symbol,
      ...(node.distance.outgoing !== undefined ? { outgoingDistance: node.distance.outgoing } : {}),
      ...(node.distance.incoming !== undefined ? { incomingDistance: node.distance.incoming } : {}),
      line: positionOfHome(node.home, templates).line,
      affectedBySignatureChange: affected.has(key),
    }));
}

function frontierEntries(
  expansion: Expansion,
  options: ExpansionOptions,
  hidden: ReadonlyMap<string, number>,
): FrontierEntry[] {
  return [...expansion.frontier.entries()]
    .sort(([left], [right]) => compareCodePoints(left, right))
    .flatMap(([key, reasons]): FrontierEntry[] => {
      const node = expansion.nodes.get(key);
      const seed = options.seeds.get(key);
      const symbol = node?.symbol ?? seed?.symbol;
      const hiddenCallers = hidden.get(key);

      if (symbol === undefined) {
        return [];
      }

      return [
        {
          symbol,
          reasons: [...reasons].sort(compareCodePoints),
          line: positionOfHome(
            node?.home ?? (seed === undefined ? undefined : homeOf(seed, options.sides)),
            options.templates,
          ).line,
          ...(hiddenCallers !== undefined ? { hiddenCallers } : {}),
        },
      ];
    });
}

function directCallersOf(expansion: Expansion, seeds: ReadonlyMap<string, Seed>): DirectCallers[] {
  return [...seeds.entries()]
    .sort(([left], [right]) => compareCodePoints(left, right))
    .map(([key, { symbol }]) => ({
      symbol,
      callers: (expansion.searches.get(key) ?? []).map(({ caller }) => caller.symbol),
    }));
}

export async function expandContext(options: ExpansionOptions): Promise<Expanded> {
  const expansion = new Expansion(options);
  const seedUnits = [...options.seeds.entries()]
    .map(([key, seed]) => ({ key, located: seed.located }))
    .sort(byKey);

  await expandLevels(expansion, seedUnits);

  const { edges, incoming } = emittedEdges(expansion);

  markUnsearchedCallers(expansion, incoming);

  const hidden = markHiddenCallers(expansion);
  const expanded = {
    edges,
    symbols: contextSymbols(
      expansion,
      affectedKeys(expansion, options.seeds, incoming),
      options.templates,
    ),
    frontier: frontierEntries(expansion, options, hidden),
    directCallers: directCallersOf(expansion, options.seeds),
  };

  options.signal?.throwIfAborted();

  return expanded;
}
