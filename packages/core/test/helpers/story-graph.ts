import type { ChangeGraph } from '../../src/pipeline/index.js';
import { Side } from '../../src/pipeline/side.js';
import {
  ChangeKind,
  EdgeKind,
  SymbolKind,
  symbolIdToKey,
  type Edge,
  StoryStepType,
  type Story,
  type SymbolChange,
  type SymbolId,
} from '../../src/types/index.js';
import { compareCodePoints } from '../../src/util/index.js';

export const DEFAULT_FILE = 'src/main.ts';

/** A changed symbol: its name (`path#name`, or a name in `src/main.ts`), declaration and changes. */
export interface ChangedSpec {
  name: string;
  line?: number;
  column?: number;
  changes?: readonly ChangeKind[];
}

export interface StoryGraphSpec {
  /** Changed symbols; by default each is declared on its own line, in list order. */
  changed: readonly (string | ChangedSpec)[];
  /**
   * Resolved edges as `from -> to`, optionally followed by `@line:column`
   * (a call site, on head unless `base` follows) and an edge kind
   * (`call` by default). A symbol not in `changed` is unchanged context.
   */
  edges?: readonly string[];
}

export interface StoryGraph {
  changes: SymbolChange[];
  graph: ChangeGraph;
}

export function symbolOf(name: string): SymbolId {
  const [filePath, qualifiedName] = name.includes('#') ? name.split('#') : [DEFAULT_FILE, name];

  return {
    repoId: 'repo',
    filePath: filePath ?? DEFAULT_FILE,
    qualifiedName: qualifiedName ?? name,
  };
}

export function nameOf(symbol: SymbolId): string {
  return symbol.filePath === DEFAULT_FILE
    ? symbol.qualifiedName
    : `${symbol.filePath}#${symbol.qualifiedName}`;
}

function changeOf(symbol: SymbolId, change: ChangeKind): SymbolChange {
  const base = {
    symbol,
    kind: SymbolKind.function,
    hunks: [
      {
        repoId: symbol.repoId,
        filePath: symbol.filePath,
        oldStart: 1,
        oldLines: 1,
        newStart: 1,
        newLines: 1,
        lines: ['-a', '+b'],
        oldNoNewlineAtEnd: false,
        newNoNewlineAtEnd: false,
      },
    ],
  };

  switch (change) {
    case ChangeKind.added:
      return { ...base, change, signatureAfter: '' };
    case ChangeKind.removed:
      return { ...base, change, signatureBefore: '' };
    case ChangeKind.modified:
      return { ...base, change, signature: '' };
    case ChangeKind.signatureChanged:
      return { ...base, change, signatureBefore: '', signatureAfter: '' };
  }
}

interface ParsedEdge {
  edge: Edge & { resolved: true };
  at?: { line: number; column: number; side: Side };
}

function parseEdge(text: string): ParsedEdge {
  const [from = '', rest = ''] = text.split(' -> ');
  const [to = '', ...options] = rest.split(' ');
  const position = options.find((option) => option.startsWith('@'));
  const kind =
    Object.values(EdgeKind).find((candidate) => options.includes(candidate)) ?? EdgeKind.call;
  const edge = { resolved: true as const, from: symbolOf(from), to: symbolOf(to), kind };

  if (position === undefined) {
    return { edge };
  }

  const [line = '1', column = '0'] = position.slice(1).split(':');

  return {
    edge,
    at: {
      line: Number(line),
      column: Number(column),
      side: options.includes(Side.base) ? Side.base : Side.head,
    },
  };
}

function changedSpecs(spec: StoryGraphSpec): ChangedSpec[] {
  return spec.changed.map((entry, index) =>
    typeof entry === 'string'
      ? { name: entry, line: (index + 1) * 10 }
      : { line: (index + 1) * 10, ...entry },
  );
}

/** A hand-built change graph, shaped as `buildChangeGraph` returns it, for the story stages. */
export function storyGraph(spec: StoryGraphSpec): StoryGraph {
  const changed = changedSpecs(spec);
  const changedKeys = new Set(changed.map((entry) => symbolIdToKey(symbolOf(entry.name))));
  const parsed = (spec.edges ?? []).map(parseEdge);
  const isChanged = (symbol: SymbolId): boolean => changedKeys.has(symbolIdToKey(symbol));
  const changes = changed.flatMap((entry) =>
    (entry.changes ?? [ChangeKind.modified]).map((kind) => changeOf(symbolOf(entry.name), kind)),
  );
  const unchanged = new Map<string, SymbolId>();

  for (const { edge } of parsed) {
    for (const end of [edge.from, edge.to].filter((symbol) => !isChanged(symbol))) {
      unchanged.set(symbolIdToKey(end), end);
    }
  }

  return {
    changes,
    graph: {
      edges: parsed
        .filter(({ edge }) => isChanged(edge.from) || isChanged(edge.to))
        .map(({ edge }) => edge),
      context: {
        symbols: [...unchanged.entries()]
          .sort(([left], [right]) => compareCodePoints(left, right))
          .map(([, symbol]) => ({ symbol, line: 1, affectedBySignatureChange: false })),
        edges: parsed
          .filter(({ edge }) => !isChanged(edge.from) && !isChanged(edge.to))
          .map(({ edge }) => edge),
        frontier: [],
      },
      typeInfo: changes.map((change) => ({
        symbol: change.symbol,
        change: change.change,
        inputTypes: [],
        outputTypes: [],
        hasChangedTypes: false,
      })),
      warnings: [],
      declarations: changed.map((entry) => ({
        symbol: symbolOf(entry.name),
        line: entry.line ?? 1,
        column: entry.column ?? 0,
      })),
      callSites: parsed.flatMap(({ edge, at }) =>
        at === undefined ? [] : [{ from: edge.from, to: edge.to, ...at }],
      ),
    },
  };
}

/** The same graph with its edge lists reversed, to show that output never follows input order. */
export function reversedEdges(graph: ChangeGraph): ChangeGraph {
  return {
    ...graph,
    edges: [...graph.edges].reverse(),
    context: { ...graph.context, edges: [...graph.context.edges].reverse() },
    callSites: [...graph.callSites].reverse(),
  };
}

/** One line per step: indent by depth, `name`, `-> name [n]` for a shared ref, `(via x, y)`. */
export function describeStories(stories: readonly Story[]): string[][] {
  return stories.map((story) =>
    story.steps.map((step) => {
      const indent = '  '.repeat(step.depth);
      const via = step.via === undefined ? '' : ` (via ${step.via.map(nameOf).join(', ')})`;
      const shown =
        step.type === StoryStepType.full
          ? nameOf(step.step.symbolChange.symbol)
          : `-> ${nameOf(step.symbol)} [${String(step.renderedInStoryIndex)}]`;

      return `${indent}${shown}${via}`;
    }),
  );
}
