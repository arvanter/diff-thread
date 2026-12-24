import type { FactKind } from '@diffthread/core/types';
import { codeKey } from './code-refs.js';
import type { FactGroup } from './facts.js';
import type { MapNode, StoryTree } from './story-tree.js';

export interface MapFact {
  kind: FactKind;
  cards: MapNode[];
  /** How many facts of this kind are about code that has no card. */
  notOnMap: number;
}

export function hasFact({ notes }: MapNode, kind: FactKind): boolean {
  return notes.facts.some((fact) => fact.kind === kind);
}

/** The kinds of fact that something in the change has. */
export function mapFacts(groups: readonly FactGroup[], trees: readonly StoryTree[]): MapFact[] {
  const nodes = trees.flatMap((tree) => tree.nodes);

  return groups
    .filter(({ found }) => found.length > 0)
    .map(({ kind, found }) => {
      const cards = nodes.filter((node) => hasFact(node, kind));
      const onMap = new Set(cards.map(({ code }) => codeKey(code)));

      return {
        kind,
        cards,
        notOnMap: found.filter(({ code }) => !onMap.has(codeKey(code))).length,
      };
    });
}
