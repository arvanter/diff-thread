import {
  ChangeKind,
  EdgeKind,
  FactKind,
  MechanicalReason,
  Side,
  SymbolKind,
  WIDELY_USED_THRESHOLD,
  symbolIdToKey,
  type Fact,
  type MechanicalChange,
  type Story,
  type SymbolChange,
  type SymbolId,
} from '../types/index.js';
import { compareCodePoints } from '../util/index.js';
import type { ChangedTestImports } from './bucket-mechanical.js';
import type { ChangeGraph, DeclarationPosition } from './build-change-graph.js';
import { findCircles, type Link } from './circles.js';
import { keysShownInFull } from './full-steps.js';
import { compareDeclarations } from './graph-positions.js';
import { isUnder } from './is-under.js';
import { FILE_START } from './line-span.js';

export interface FindFactsOptions {
  /** The changes the graph and the stories were built from. */
  changes: SymbolChange[];
  graph: ChangeGraph;
  stories: Story[];
  mechanicalChanges: MechanicalChange[];
  changedTests: ChangedTestImports;
}

const SET_ASIDE_REASONS: ReadonlySet<MechanicalReason> = new Set([
  MechanicalReason.generated,
  MechanicalReason.config,
]);

const NEVER_IMPORTED_BY_NAME: ReadonlySet<SymbolKind> = new Set([
  SymbolKind.template,
  SymbolKind.styles,
  SymbolKind.module,
]);

function fileKey({ repoId, filePath }: { repoId: string; filePath: string }): string {
  return `${repoId}:${filePath}`;
}

function changedSymbols(changes: readonly SymbolChange[]): Map<string, SymbolId> {
  return new Map(changes.map(({ symbol }) => [symbolIdToKey(symbol), symbol]));
}

function callersNotUpdated({ changes, graph, mechanicalChanges }: FindFactsOptions): Fact[] {
  const changed = changedSymbols(changes);
  const signatureChanged = changedSymbols(
    changes.filter((change) => change.change === ChangeKind.signatureChanged),
  );
  const setAside = new Set(
    mechanicalChanges.filter((entry) => SET_ASIDE_REASONS.has(entry.reason)).map(fileKey),
  );
  const isNotUpdated = (caller: SymbolId): boolean =>
    !changed.has(symbolIdToKey(caller)) && !setAside.has(fileKey(caller));

  return graph.directCallers
    .filter(
      ({ symbol, callers }) =>
        signatureChanged.has(symbolIdToKey(symbol)) && callers.some(isNotUpdated),
    )
    .map(({ symbol }) => ({ kind: FactKind.callersNotUpdated, symbol }));
}

function linksInNewCode(graph: ChangeGraph): Link[] {
  return graph.edgeUses.flatMap(({ edge, uses }) =>
    edge.resolved && edge.kind !== EdgeKind.typeUsage && uses.some((use) => use.side === Side.head)
      ? [{ from: symbolIdToKey(edge.from), to: symbolIdToKey(edge.to) }]
      : [],
  );
}

function shownInFull({ changes, stories }: FindFactsOptions): string[] {
  const shown = keysShownInFull(stories.flatMap((story) => story.steps));
  const inFull = new Set(shown);
  const missing = [...changedSymbols(changes).keys()].find((key) => !inFull.has(key));

  if (missing !== undefined) {
    throw new Error(`findFacts: ${missing} changed but no story shows it in full (pipeline bug)`);
  }

  return shown;
}

function declarationLookup({
  context,
  declarations,
}: ChangeGraph): (key: string) => DeclarationPosition {
  const unchanged = context.symbols.map(({ symbol, line }) => ({ ...FILE_START, symbol, line }));
  const declared = new Map(
    [...unchanged, ...declarations].map((entry) => [symbolIdToKey(entry.symbol), entry]),
  );

  return (key) => {
    const declaration = declared.get(key);

    if (declaration === undefined) {
      throw new Error(
        `findFacts: ${key} is linked in the new code but is neither changed nor in the context (pipeline bug)`,
      );
    }

    return declaration;
  };
}

function circularDependencies(options: FindFactsOptions): Fact[] {
  const declarationOf = declarationLookup(options.graph);
  const symbolOf = (key: string): SymbolId => declarationOf(key).symbol;

  return findCircles({
    links: linksInNewCode(options.graph),
    shown: shownInFull(options),
    compareKeys: (left, right) => compareDeclarations(declarationOf(left), declarationOf(right)),
  }).map(({ from, to, path }) => ({
    kind: FactKind.circularDependency,
    from: symbolOf(from),
    to: symbolOf(to),
    path: path.map(symbolOf),
  }));
}

function gaps({ edges }: ChangeGraph): Fact[] {
  const symbols = new Map(
    edges.filter((edge) => !edge.resolved).map(({ from }) => [symbolIdToKey(from), from]),
  );

  return [...symbols.values()].map((symbol) => ({ kind: FactKind.gap, symbol }));
}

function noChangedTest({ changes, changedTests }: FindFactsOptions): Fact[] {
  const { imported, unresolved } = changedTests;

  if (unresolved.length > 0) {
    return [];
  }

  const importable = changes.filter(
    ({ change, kind }) => change !== ChangeKind.removed && !NEVER_IMPORTED_BY_NAME.has(kind),
  );

  return [...changedSymbols(importable).values()]
    .filter((symbol) => !imported.some((target) => isUnder(symbol, target)))
    .map((symbol) => ({ kind: FactKind.noChangedTest, symbol }));
}

function usersOn(side: Side, graph: ChangeGraph): ReadonlyMap<string, ReadonlySet<string>> {
  const users = new Map<string, Set<string>>();

  for (const { edge, uses } of graph.edgeUses) {
    if (edge.resolved && uses.some((use) => use.side === side)) {
      const key = symbolIdToKey(edge.to);

      users.set(key, (users.get(key) ?? new Set()).add(symbolIdToKey(edge.from)));
    }
  }

  return users;
}

function widelyUsed({ changes, graph }: FindFactsOptions): Fact[] {
  const inNewCode = changedSymbols(changes.filter(({ change }) => change !== ChangeKind.removed));
  const users = { [Side.base]: usersOn(Side.base, graph), [Side.head]: usersOn(Side.head, graph) };
  const hidden = new Map(
    graph.context.frontier.map((entry) => [symbolIdToKey(entry.symbol), entry.hiddenCallers ?? 0]),
  );

  return [...changedSymbols(changes)]
    .map(([key, symbol]) => {
      const linked = users[inNewCode.has(key) ? Side.head : Side.base].get(key)?.size ?? 0;

      return { kind: FactKind.widelyUsed, symbol, users: linked + (hidden.get(key) ?? 0) };
    })
    .filter((fact) => fact.users >= WIDELY_USED_THRESHOLD);
}

function sortKeys(fact: Fact): readonly [string, string, string] {
  return fact.kind === FactKind.circularDependency
    ? [fact.kind, symbolIdToKey(fact.to), symbolIdToKey(fact.from)]
    : [fact.kind, symbolIdToKey(fact.symbol), ''];
}

function compareFacts(left: Fact, right: Fact): number {
  const [leftKind, leftSymbol, leftStart] = sortKeys(left);
  const [rightKind, rightSymbol, rightStart] = sortKeys(right);

  return (
    compareCodePoints(leftKind, rightKind) ||
    compareCodePoints(leftSymbol, rightSymbol) ||
    compareCodePoints(leftStart, rightStart)
  );
}

/**
 * Works out the facts a reviewer can check about the changed symbols, from
 * the finished graph and stories. Throws, as a pipeline bug, when a changed
 * symbol is in no story, or when a circle runs through a symbol that is
 * neither changed nor in the context.
 */
export function findFacts(options: FindFactsOptions): Fact[] {
  return [
    ...callersNotUpdated(options),
    ...circularDependencies(options),
    ...gaps(options.graph),
    ...noChangedTest(options),
    ...widelyUsed(options),
  ].sort(compareFacts);
}
