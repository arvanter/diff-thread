import {
  FactKind,
  symbolIdToKey,
  type Fact,
  type SymbolId,
  type UnresolvedTestImport,
  type Walkthrough,
} from '@diffthread/core/types';
import { areInOldCode, codeRefs, type CodeRef, type RefTo } from './code-refs.js';
import { lookupBy } from './collections.js';
import type { Piece, ReviewStory } from './stories.js';

export interface FoundFact {
  code: CodeRef;
  /** A circular dependency's code in order, starting and ending with `code`. */
  circle?: CodeRef[];
  /** How many pieces of code use it, for `widely-used`. */
  users?: number;
}

export interface FactGroup {
  kind: FactKind;
  found: FoundFact[];
  /** Present when `no-changed-test` could not be given: these can bring in any changed code. */
  lostImports?: UnresolvedTestImport[];
}

export interface StoryWarning {
  kind: FactKind;
  pieces: Piece[];
}

export const WARNING_KINDS: readonly FactKind[] = [
  FactKind.callersNotUpdated,
  FactKind.circularDependency,
  FactKind.gap,
];

const GROUP_ORDER: readonly FactKind[] = [
  ...WARNING_KINDS,
  ...Object.values(FactKind).filter((kind) => !WARNING_KINDS.includes(kind)),
];

function gapsOnlyInOldCode({ edgeUses }: Walkthrough): (symbol: SymbolId) => boolean {
  const inNewCode = new Set<string>();
  const inOldCode = new Set<string>();

  for (const { edge, uses } of edgeUses) {
    if (!edge.resolved) {
      (areInOldCode(uses) ? inOldCode : inNewCode).add(symbolIdToKey(edge.from));
    }
  }

  return (symbol) => {
    const key = symbolIdToKey(symbol);

    return inOldCode.has(key) && !inNewCode.has(key);
  };
}

function foundFact(
  fact: Fact,
  refTo: RefTo,
  isOnlyInOldCode: (symbol: SymbolId) => boolean,
): FoundFact {
  switch (fact.kind) {
    case FactKind.callersNotUpdated:
    case FactKind.noChangedTest:
      return { code: refTo(fact.symbol) };
    case FactKind.circularDependency:
      return { code: refTo(fact.to), circle: fact.path.map((symbol) => refTo(symbol)) };
    case FactKind.gap:
      return { code: refTo(fact.symbol, { isOldCode: isOnlyInOldCode(fact.symbol) }) };
    case FactKind.widelyUsed:
      return { code: refTo(fact.symbol), users: fact.users };
  }
}

function lostImportsOf(
  kind: FactKind,
  { unresolvedTestImports }: Walkthrough,
): Pick<FactGroup, 'lostImports'> {
  return kind === FactKind.noChangedTest && unresolvedTestImports.length > 0
    ? { lostImports: unresolvedTestImports }
    : {};
}

export function factGroups(walkthrough: Walkthrough, stories: readonly ReviewStory[]): FactGroup[] {
  const refTo = codeRefs(stories, walkthrough);
  const isOnlyInOldCode = gapsOnlyInOldCode(walkthrough);
  const pieces = stories.flatMap((story) => story.pieces);

  return GROUP_ORDER.map((kind) => {
    const found = walkthrough.facts
      .filter((fact) => fact.kind === kind)
      .map((fact) => foundFact(fact, refTo, isOnlyInOldCode));
    const foundIn = lookupBy(found, ({ code }) => code.piece);

    return {
      kind,
      found: [...pieces, undefined].flatMap(foundIn),
      ...lostImportsOf(kind, walkthrough),
    };
  });
}

export function storyWarnings(
  { pieces }: ReviewStory,
  groups: readonly FactGroup[],
): StoryWarning[] {
  return groups
    .filter(({ kind }) => WARNING_KINDS.includes(kind))
    .map(({ kind, found }) => ({
      kind,
      pieces: pieces.filter((piece) => found.some(({ code }) => code.piece === piece)),
    }))
    .filter((warning) => warning.pieces.length > 0);
}
