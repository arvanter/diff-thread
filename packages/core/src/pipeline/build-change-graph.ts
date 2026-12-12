import {
  ChangeKind,
  FileDiffStatus,
  symbolIdToKey,
  type ContextGraph,
  type Edge,
  type FileDiff,
  type SymbolChange,
} from '../types/index.js';
import { TargetSide } from './edge-targets.js';
import type { LoadedProjects } from './load-projects.js';
import { nextTurn } from './next-turn.js';
import { Side } from './side.js';
import { expandContext, type ExpansionSides, type Seed } from './context-expansion.js';
import { walkSymbol, type LocatedSymbol } from './symbol-walk.js';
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
   * Every edge with a changed end: each changed symbol's outgoing edges to
   * repo code, walked on head (base for a removed symbol), and the edges
   * into a changed symbol from the unchanged context. Only edges that start
   * in a changed symbol may be unresolved. Sorted by `from`, then resolved
   * before unresolved, then `to` or `toHint`, then kind, then reason.
   */
  edges: Edge[];
  /** The unchanged code around the change; its edges have two unchanged ends. */
  context: ContextGraph;
  /** One entry per change, in the order of `changes`. */
  typeInfo: ChangeTypeInfo[];
}

const CHUNK_SIZE = 25;

function located(change: SymbolChange, sides: ExpansionSides): LocatedSymbol | undefined {
  const removed = change.change === ChangeKind.removed;
  const side = sides[removed ? Side.base : Side.head];
  const path = removed ? (change.oldFilePath ?? change.symbol.filePath) : change.symbol.filePath;
  const file = side.sourceFile(path);
  const entry =
    file === undefined
      ? undefined
      : side
          .index(file)
          .entries.find((candidate) => candidate.qualifiedName === change.symbol.qualifiedName);

  return entry === undefined ? undefined : { side, symbol: change.symbol, entry };
}

interface GraphContext {
  sides: ExpansionSides;
  seeds: Map<string, Seed>;
  changedKeys: ReadonlySet<string>;
}

function walkChange(change: SymbolChange, context: GraphContext): ChangeTypeInfo {
  const walked = located(change, context.sides);
  const { symbol, oldFilePath } = change;
  const key = symbolIdToKey(symbol);
  const seed = context.seeds.get(key) ?? { symbol, located: [], signatureChanged: false };
  const identity = {
    symbol,
    change: change.change,
    ...(oldFilePath !== undefined ? { oldFilePath } : {}),
  };

  seed.signatureChanged ||= change.change === ChangeKind.signatureChanged;
  context.seeds.set(key, seed);

  if (walked === undefined) {
    return { ...identity, inputTypes: [], outputTypes: [], hasChangedTypes: false };
  }

  seed.located.push(walked);
  walkSymbol(walked);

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

/**
 * Resolves the outgoing call, reference and type-usage edges of every
 * changed symbol. Targets in packages and lib files get no edge; targets
 * that can't be resolved statically get an unresolved edge with a reason.
 * Also reads each change's parameter and return annotations, and loads the
 * unchanged context around the changes with its frontier. The first caller
 * search on a side builds that side's language service, which blocks for a
 * few seconds on a large program. Yields between changes, searches and
 * walks; rejects with the signal's reason once `signal` is aborted.
 */
export async function buildChangeGraph(options: BuildChangeGraphOptions): Promise<ChangeGraph> {
  const { projects, files, changes, signal } = options;

  signal?.throwIfAborted();

  const sides: ExpansionSides = {
    base: new TargetSide(projects.base, headPaths(files)),
    head: new TargetSide(projects.head, (path) => path),
  };
  const context: GraphContext = {
    sides,
    seeds: new Map(),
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

  const expanded = await expandContext({
    sides,
    seeds: context.seeds,
    ...(signal !== undefined ? { signal } : {}),
  });
  const touchesChange = (edge: Edge): boolean =>
    context.changedKeys.has(symbolIdToKey(edge.from)) ||
    (edge.resolved && context.changedKeys.has(symbolIdToKey(edge.to)));

  return {
    edges: expanded.edges.filter(touchesChange),
    context: {
      symbols: expanded.symbols,
      edges: expanded.edges.filter((edge) => !touchesChange(edge)),
      frontier: expanded.frontier,
    },
    typeInfo,
  };
}
