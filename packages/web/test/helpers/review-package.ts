import {
  ChangeKind,
  DiffLineMarker,
  EdgeKind,
  SCHEMA_VERSION,
  Side,
  StoryStepType,
  SymbolKind,
  UnresolvedReason,
  type ContextSymbol,
  type DiffHunk,
  type Edge,
  type EdgeUse,
  type EdgeUses,
  type ReviewPackage,
  type Story,
  type StoryStep,
  type SymbolChange,
  type SymbolId,
  type Walkthrough,
} from '@diffthread/core/types';

export const REPO = 'repo';

export function symbolAt(filePath: string, qualifiedName: string): SymbolId {
  return { repoId: REPO, filePath, qualifiedName };
}

/** `src/pay/send` is `send` in `src/pay/send.ts`. */
export function symbolIn(path: string): SymbolId {
  return symbolAt(`${path}.ts`, path.split('/').at(-1) ?? '');
}

export function hunkOf(filePath: string, added: number, removed: number): DiffHunk {
  const lines = (count: number, marker: DiffLineMarker): string[] =>
    Array.from({ length: count }, (_, index) => `${marker}line ${String(index)}`);

  return {
    repoId: REPO,
    filePath,
    oldStart: 10,
    oldLines: removed,
    newStart: 10,
    newLines: added,
    lines: [...lines(removed, DiffLineMarker.removed), ...lines(added, DiffLineMarker.added)],
    oldNoNewlineAtEnd: false,
    newNoNewlineAtEnd: false,
  };
}

export function modified(symbol: SymbolId, ...hunks: DiffHunk[]): SymbolChange {
  return {
    symbol,
    kind: SymbolKind.function,
    change: ChangeKind.modified,
    signature: 'signature',
    hunks,
  };
}

export function signatureChanged(symbol: SymbolId, ...hunks: DiffHunk[]): SymbolChange {
  return {
    symbol,
    kind: SymbolKind.function,
    change: ChangeKind.signatureChanged,
    signatureBefore: 'before',
    signatureAfter: 'after',
    hunks,
  };
}

export function added(symbol: SymbolId, ...hunks: DiffHunk[]): SymbolChange {
  return {
    symbol,
    kind: SymbolKind.function,
    change: ChangeKind.added,
    signatureAfter: 'signature',
    hunks,
  };
}

export function removed(symbol: SymbolId, ...hunks: DiffHunk[]): SymbolChange {
  return {
    symbol,
    kind: SymbolKind.function,
    change: ChangeKind.removed,
    signatureBefore: 'signature',
    hunks,
  };
}

export function unchanged(symbol: SymbolId, line: number): ContextSymbol {
  return {
    symbol,
    line,
    outgoingDistance: 1,
    incomingDistance: 1,
    affectedBySignatureChange: false,
  };
}

export function fullStep(symbolChange: SymbolChange, depth = 0): StoryStep {
  return {
    type: StoryStepType.full,
    depth,
    step: {
      symbolChange,
      incoming: [],
      outgoing: [],
      inputTypes: [],
      outputTypes: [],
      hasChangedTypes: false,
    },
  };
}

export function sharedStep(symbol: SymbolId, renderedInStoryIndex: number): StoryStep {
  return { type: StoryStepType.sharedRef, depth: 1, symbol, renderedInStoryIndex };
}

export function story(entry: SymbolChange, ...rest: StoryStep[]): Story {
  return { entryPoint: entry.symbol, steps: [fullStep(entry), ...rest] };
}

export function gap(
  from: SymbolId,
  toHint: string,
  reason: UnresolvedReason,
): Extract<Edge, { resolved: false }> {
  return { resolved: false, from, toHint, kind: EdgeKind.call, reason };
}

export function call(from: SymbolId, to: SymbolId): Extract<Edge, { resolved: true }> {
  return { resolved: true, from, to, kind: EdgeKind.call };
}

export function useAt(line: number, extra: Partial<EdgeUse> = {}): EdgeUse {
  return { side: Side.head, start: { line, column: 2 }, end: { line, column: 8 }, ...extra };
}

/** One use whose target couldn't be found. */
export function missing(from: SymbolId, text: string, side: Side = Side.head): EdgeUses {
  return { edge: gap(from, text, UnresolvedReason.noSymbol), uses: [useAt(3, { side })] };
}

export function walkthroughOf(parts: Partial<Walkthrough> = {}): Walkthrough {
  return {
    schemaVersion: SCHEMA_VERSION,
    repos: [{ id: REPO }],
    stories: [],
    mechanicalChanges: [],
    testChanges: [],
    unresolvedTestImports: [],
    context: { symbols: [], edges: [], frontier: [] },
    unresolvedEdges: [],
    edgeUses: [],
    facts: [],
    symbolRanges: [],
    unclassifiedChanges: [],
    metadata: {
      baseRef: 'main',
      headRef: 'feat/order-refunds',
      baseCommit: 'a'.repeat(40),
      headCommit: 'b'.repeat(40),
      project: 'tsconfig.json',
      warnings: [],
    },
    ...parts,
  };
}

export function packageOf(
  parts: Partial<Walkthrough> = {},
  rest: Partial<Omit<ReviewPackage, 'walkthrough'>> = {},
): ReviewPackage {
  return { walkthrough: walkthroughOf(parts), sources: [], setAside: [], ...rest };
}
