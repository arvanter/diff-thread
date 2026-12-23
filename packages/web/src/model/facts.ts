import {
  FactKind,
  Side,
  symbolIdToKey,
  type Fact,
  type SymbolId,
  type Walkthrough,
} from '@diffthread/core/types';
import { codeRefs, type CodeRef, type RefTo } from './code-refs.js';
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

const GROUP_ORDER: readonly FactKind[] = [...WARNING_KINDS, FactKind.widelyUsed];

function gapsOnlyInOldCode({ edgeUses }: Walkthrough): (symbol: SymbolId) => boolean {
  const inNewCode = new Set<string>();
  const inOldCode = new Set<string>();

  for (const { edge, uses } of edgeUses) {
    if (!edge.resolved) {
      const isOld = uses.some(({ side }) => side === Side.base);

      (isOld ? inOldCode : inNewCode).add(symbolIdToKey(edge.from));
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
      return { code: refTo(fact.symbol) };
    case FactKind.circularDependency:
      return { code: refTo(fact.to), circle: fact.path.map((symbol) => refTo(symbol)) };
    case FactKind.gap:
      return { code: refTo(fact.symbol, { isOldCode: isOnlyInOldCode(fact.symbol) }) };
    case FactKind.widelyUsed:
      return { code: refTo(fact.symbol), users: fact.users };
  }
}

export function factGroups(walkthrough: Walkthrough, stories: readonly ReviewStory[]): FactGroup[] {
  const refTo = codeRefs(stories, walkthrough.context.symbols);
  const isOnlyInOldCode = gapsOnlyInOldCode(walkthrough);
  const pieces = stories.flatMap((story) => story.pieces);

  return GROUP_ORDER.map((kind) => {
    const found = walkthrough.facts
      .filter((fact) => fact.kind === kind)
      .map((fact) => foundFact(fact, refTo, isOnlyInOldCode));

    return {
      kind,
      found: [
        ...pieces.flatMap((piece) => found.filter(({ code }) => code.piece === piece)),
        ...found.filter(({ code }) => code.piece === undefined),
      ],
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
