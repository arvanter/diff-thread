import {
  ChangeKind,
  symbolIdToKey,
  Side,
  type ContextGraph,
  type Edge,
  type EdgeUses,
  type FileDiff,
  type SymbolChange,
  type SymbolRanges,
} from '../types/index.js';
import { readInlineTemplate } from './angular-resource-links.js';
import { readTemplateBindings } from './angular-template-bindings.js';
import { TargetSide } from './edge-targets.js';
import { isTestFile } from './file-rules.js';
import { headPaths } from './head-paths.js';
import type { LoadedProjects } from './load-projects.js';
import type { LinkedResources } from './resource-owners.js';
import { nextTurn } from './next-turn.js';
import {
  expandContext,
  type DirectCallers,
  type ExpansionSides,
  type Seed,
} from './context-expansion.js';
import {
  callSites,
  declarationPositions,
  edgeUsesOf,
  type CallSite,
  type DeclarationPosition,
} from './graph-positions.js';
import { symbolRanges } from './symbol-ranges.js';
import { isTemplate, walkSymbol, type Located } from './symbol-walk.js';
import { TemplateLinks, type TemplateSupport } from './template-edges.js';
import { sideWarnings } from './unresolved-imports.js';
import { typeInfoOf, type ChangeTypeInfo } from './type-info.js';

export type { ChangeTypeInfo } from './type-info.js';
export type { CallSite, DeclarationPosition } from './graph-positions.js';
export type { DirectCallers } from './context-expansion.js';

export interface BuildChangeGraphOptions {
  projects: LoadedProjects;
  /** The parsed diff, for the renames and deletions that decide a target's path. */
  files: FileDiff[];
  changes: SymbolChange[];
  /** Every template and style file linked on each side, from `mapHunksToSymbols`. */
  linkedResources: LinkedResources;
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
  /** Linked files that could not be read, and the pipes and elements changed templates use but don't link, labelled with their side. Sorted by code point. */
  warnings: string[];
  /**
   * Runtime only, never in the Walkthrough. Where each changed symbol is
   * declared: 1-based line counting `\n` only, 0-based column in UTF-16
   * code units; head side, base side for a symbol only in base. A template
   * or styles symbol linked by one class takes its class's position; a
   * shared one, a `<module>` symbol and an unlocated change take line 1,
   * column 0. One entry per changed symbol, sorted by `symbolIdToKey`.
   */
  declarations: DeclarationPosition[];
  /**
   * Runtime only, never in the Walkthrough. One entry per resolved
   * `(from, to)` pair in `edges` and `context.edges` found in TypeScript
   * code: the earliest position of that pair over its kinds, in `from`'s
   * code on head, or on base when head has none. Template edges have no
   * entry. Sorted by `from`, then `to`, by `symbolIdToKey`.
   */
  callSites: CallSite[];
  /**
   * Runtime only, never in the Walkthrough. One entry per changed symbol:
   * every caller its search finds, changed or not, including those the
   * caller cap keeps out of `edges`. A symbol is never its own caller.
   * Entries and callers are sorted by `symbolIdToKey`.
   */
  directCallers: DirectCallers[];
  /**
   * Goes into the Walkthrough as `edgeUses`, unlike `declarations`,
   * `callSites` and `directCallers`. Where each edge of `edges` and
   * `context.edges` is made, in TypeScript code and in templates: every use
   * in `from`'s head code, or in its base code when head has none. One entry
   * per edge; its uses are empty only for a shared template or styles file's
   * link back to a class. Sorted as `edges`.
   */
  edgeUses: EdgeUses[];
  /**
   * Goes into the Walkthrough as `symbolRanges`. The lines each changed
   * symbol and each symbol of `context` is on, on both sides. Sorted by
   * `symbolIdToKey`.
   */
  symbolRanges: SymbolRanges[];
}

const CHUNK_SIZE = 25;

const TEMPLATE_SUPPORT: TemplateSupport = {
  readBindings: readTemplateBindings,
  inlineTemplate: readInlineTemplate,
};

function located(change: SymbolChange, context: GraphContext): Located | undefined {
  const removed = change.change === ChangeKind.removed;
  const side = context.sides[removed ? Side.base : Side.head];
  const path = removed ? (change.oldFilePath ?? change.symbol.filePath) : change.symbol.filePath;
  const file = side.sourceFile(path);
  const entry =
    file === undefined
      ? undefined
      : side
          .index(file)
          .entries.find((candidate) => candidate.qualifiedName === change.symbol.qualifiedName);

  return entry === undefined
    ? context.templates.locate(change.symbol, side)
    : { side, symbol: change.symbol, entry };
}

interface GraphContext {
  sides: ExpansionSides;
  templates: TemplateLinks;
  seeds: Map<string, Seed>;
  changedKeys: ReadonlySet<string>;
  warnings: Record<Side, string[]>;
}

function walkChange(change: SymbolChange, context: GraphContext): ChangeTypeInfo {
  const walked = located(change, context);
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

  if (walked !== undefined) {
    seed.located.push(walked);
    context.warnings[walked.side === context.sides.base ? Side.base : Side.head].push(
      ...context.templates.warningsOf(walked),
    );
  }

  if (walked === undefined || isTemplate(walked)) {
    return { ...identity, inputTypes: [], outputTypes: [], hasChangedTypes: false };
  }

  walkSymbol(walked);

  return {
    ...identity,
    ...typeInfoOf(walked.entry, walked.side, {
      keys: context.changedKeys,
      repoId: symbol.repoId,
    }),
  };
}

function assertNoTestFiles(changes: readonly SymbolChange[]): void {
  const inTest = changes.find((change) => isTestFile(change.symbol.filePath));

  if (inTest !== undefined) {
    throw new Error(
      `buildChangeGraph: ${inTest.symbol.filePath}#${inTest.symbol.qualifiedName} is in a test file; test files are bucketed before the graph (pipeline bug)`,
    );
  }
}

/**
 * Resolves the outgoing call, reference and type-usage edges of every
 * changed symbol. Targets in packages, lib files and test files get no
 * edge, and no caller is found in a test file; targets that can't be
 * resolved statically get an unresolved edge with a reason. Throws, as a
 * pipeline bug, when a change is in a test file.
 * Also reads each change's parameter and return annotations, and loads the
 * unchanged context around the changes with its frontier. The first caller
 * search on a side builds that side's language service, which blocks for a
 * few seconds on a large program. Yields between changes, searches and
 * walks; rejects with the signal's reason once `signal` is aborted.
 */
export async function buildChangeGraph(options: BuildChangeGraphOptions): Promise<ChangeGraph> {
  const { projects, files, changes, linkedResources, signal } = options;

  signal?.throwIfAborted();
  assertNoTestFiles(changes);

  const sides: ExpansionSides = {
    base: new TargetSide(projects.base, headPaths(files)),
    head: new TargetSide(projects.head, (path) => path),
  };
  const templates = new TemplateLinks(sides, linkedResources, TEMPLATE_SUPPORT);
  const context: GraphContext = {
    sides,
    templates,
    seeds: new Map(),
    changedKeys: new Set(changes.map((change) => symbolIdToKey(change.symbol))),
    warnings: { base: [], head: [] },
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
    templates,
    ...(signal !== undefined ? { signal } : {}),
  });
  const ranges = symbolRanges(
    [...changes, ...expanded.symbols].map(({ symbol }) => symbol),
    { sides, linkedResources, files },
  );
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
    warnings: sideWarnings(
      [...context.warnings.base, ...ranges.warnings.base],
      [...context.warnings.head, ...ranges.warnings.head],
    ),
    declarations: declarationPositions([...context.seeds.values()], sides, templates),
    callSites: callSites(expanded.edges, sides),
    directCallers: expanded.directCallers,
    edgeUses: edgeUsesOf(expanded.edges, sides, templates),
    symbolRanges: ranges.table,
  };
}
