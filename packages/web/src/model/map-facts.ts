import type { FactKind } from '@diffthread/core/types';
import { codeKey } from './code-refs.js';
import { WARNING_KINDS, type FactGroup } from './facts.js';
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

export function hasWarning(node: MapNode): boolean {
  return WARNING_KINDS.some((kind) => hasFact(node, kind));
}

export function countWithFact(nodes: readonly MapNode[], kind: FactKind): number {
  return nodes.filter((node) => hasFact(node, kind)).length;
}

/** The kinds of fact that something in the change has. */
export function mapFacts(
  groups: readonly FactGroup[],
  boxes: readonly Pick<StoryTree, 'nodes'>[],
): MapFact[] {
  const nodes = boxes.flatMap((box) => box.nodes);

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
