import {
  ChangeKind,
  StoryStepType,
  symbolIdToKey,
  type EdgeUses,
  type StoryStep,
  type SymbolId,
  type Walkthrough,
} from '@diffthread/core/types';
import type { CardNotes } from './card-notes.js';
import {
  areInOldCode,
  codeKey,
  codeRefs,
  isOldUse,
  isRemoved,
  type CodeRef,
  type RefTo,
} from './code-refs.js';
import { lookupBy, uniqueBy } from './collections.js';
import type { ReviewStory } from './stories.js';

export const MapNodeKind = {
  changed: 'changed',
  /** Code in no story on the way from one changed piece to the next, nearly always unchanged. */
  unchanged: 'unchanged',
  /** Stands for the card of a piece that another story shows. */
  tag: 'tag',
} as const;

export type MapNodeKind = (typeof MapNodeKind)[keyof typeof MapNodeKind];

export interface MapNode {
  /** Unique on the map, and the same for the same change. */
  id: string;
  kind: MapNodeKind;
  code: CodeRef;
  notes: CardNotes;
  /** The card it is read from. */
  from?: MapNode;
  /** Whether only the old code of that card used it. */
  isOldUse: boolean;
  /** Both count from 0: columns to the right, rows downward. */
  column: number;
  row: number;
}

export interface MapLink {
  from: MapNode;
  to: MapNode;
  /** Whether only the old code had this use. */
  isOldUse: boolean;
}

export interface StoryTree {
  story: ReviewStory;
  /** In reading order. */
  nodes: MapNode[];
  /** Between cards of this story, and not part of the reading order. */
  others: MapLink[];
}

type CardContent = Pick<MapNode, 'kind' | 'code' | 'notes'>;

interface CodeUse {
  /** Its place in the Walkthrough's `edgeUses`. */
  index: number;
  from: CodeRef;
  to: CodeRef;
}

interface GrowingTree {
  nodes: MapNode[];
  add: (content: CardContent, from?: MapNode) => MapNode;
}

interface CodeLookups {
  refTo: RefTo;
  notesOf: (code: CodeRef) => CardNotes;
  isOnlyUsedByOldCode: (from: CodeRef, to: CodeRef) => boolean;
  usesFrom: (code: CodeRef) => readonly CodeUse[];
}

const NO_NOTES: CardNotes = { facts: [], gaps: [] };

function isDrawnAsOld(from: CodeRef, to: CodeRef, { isOnlyUsedByOldCode }: CodeLookups): boolean {
  return isRemoved(from) || isOnlyUsedByOldCode(from, to);
}

function growingTree(storyNumber: number, lookups: CodeLookups): GrowingTree {
  const nodes: MapNode[] = [];

  return {
    nodes,
    add: (content, from) => {
      const isFirstFrom = from !== undefined && !nodes.some((node) => node.from === from);
      const node = {
        ...content,
        id: `${String(storyNumber)}-${String(nodes.length)}`,
        ...(from === undefined ? {} : { from }),
        isOldUse: from !== undefined && isDrawnAsOld(from.code, content.code, lookups),
        column: from === undefined ? 0 : from.column + 1,
        row: isFirstFrom ? from.row : Math.max(-1, ...nodes.map(({ row }) => row)) + 1,
      };

      nodes.push(node);

      return node;
    },
  };
}

function lastOnTheWay(tree: GrowingTree, from: MapNode, way: readonly CardContent[]): MapNode {
  let last = from;

  for (const content of way) {
    const before = tree.nodes.filter((node) => node.from === last).at(-1);
    const isShared = before !== undefined && codeKey(before.code) === codeKey(content.code);

    last = isShared ? before : tree.add(content, last);
  }

  return last;
}

function contentOf(step: StoryStep, { refTo, notesOf }: CodeLookups): CardContent {
  if (step.type === StoryStepType.sharedRef) {
    const code = refTo(step.symbol);

    if (code.piece === undefined) {
      throw new Error(`No story shows ${step.symbol.qualifiedName} in full.`);
    }

    return { kind: MapNodeKind.tag, code, notes: NO_NOTES };
  }

  const { symbol, change } = step.step.symbolChange;
  const code = refTo(symbol, { isOldCode: change === ChangeKind.removed });

  return { kind: MapNodeKind.changed, code, notes: notesOf(code) };
}

function wayOf({ via = [] }: StoryStep, { refTo, notesOf }: CodeLookups): CardContent[] {
  return via.map((symbol) => {
    const code = refTo(symbol);

    return { kind: MapNodeKind.unchanged, code, notes: notesOf(code) };
  });
}

function cardThatUses(
  { code }: CardContent,
  oldAndNew: readonly MapNode[],
  { isOnlyUsedByOldCode }: CodeLookups,
): MapNode | undefined {
  const isReadFromOld = (card: MapNode): boolean =>
    isRemoved(code) || isOnlyUsedByOldCode(card.code, code);

  return oldAndNew.find((card) => isRemoved(card.code) === isReadFromOld(card)) ?? oldAndNew[0];
}

function readingOrder(
  storyNumber: number,
  steps: readonly StoryStep[],
  lookups: CodeLookups,
): MapNode[] {
  const tree = growingTree(storyNumber, lookups);
  const lastReadAt: MapNode[][] = [];

  for (const step of steps) {
    const content = contentOf(step, lookups);
    const way = wayOf(step, lookups);
    const before = cardThatUses(way[0] ?? content, lastReadAt[step.depth - 1] ?? [], lookups);
    const card = tree.add(
      content,
      before === undefined ? undefined : lastOnTheWay(tree, before, way),
    );

    const sameName = (lastReadAt[step.depth] ?? []).filter(
      ({ code }) => symbolIdToKey(code.symbol) === symbolIdToKey(content.code.symbol),
    );

    lastReadAt[step.depth] = [...sameName, card];
  }

  return tree.nodes;
}

function linkKey({ from, to }: MapLink): string {
  return `${from.id} ${to.id}`;
}

function otherLinks(nodes: readonly MapNode[], lookups: CodeLookups): MapLink[] {
  const cardsOf = lookupBy(nodes, ({ kind, code }) =>
    kind === MapNodeKind.tag ? symbolIdToKey(code.symbol) : codeKey(code),
  );
  const firstCard = (code: CodeRef): MapNode | undefined =>
    cardsOf(codeKey(code))[0] ?? cardsOf(symbolIdToKey(code.symbol))[0];

  const linkOf = (start: CodeRef, end: CodeRef): MapLink[] => {
    const from = firstCard(start);
    const to = firstCard(end);

    return from === undefined || to === undefined
      ? []
      : [{ from, to, isOldUse: isDrawnAsOld(start, end, lookups) }];
  };

  const read = new Set(
    nodes
      .flatMap(({ from, code }) => (from === undefined ? [] : linkOf(from.code, code)))
      .map(linkKey),
  );
  const used = nodes
    .filter(({ kind }) => kind !== MapNodeKind.tag)
    .flatMap(({ code }) => lookups.usesFrom(code))
    .sort((left, right) => left.index - right.index)
    .flatMap(({ from, to }) => linkOf(from, to));

  return uniqueBy(used, linkKey).filter(
    (link) => link.from !== link.to && !read.has(linkKey(link)),
  );
}

function usesByStart(edgeUses: readonly EdgeUses[], refTo: RefTo): CodeLookups['usesFrom'] {
  const resolved = edgeUses.flatMap(({ edge, uses }, index) => {
    const side = { isOldCode: areInOldCode(uses) };

    return edge.resolved ? [{ index, from: refTo(edge.from, side), to: refTo(edge.to, side) }] : [];
  });
  const usesOf = lookupBy(resolved, ({ from }) => codeKey(from));

  return (code) => usesOf(codeKey(code));
}

function usedOnlyByOldCode(edgeUses: readonly EdgeUses[]): CodeLookups['isOnlyUsedByOldCode'] {
  const pairKey = (from: SymbolId, to: SymbolId): string =>
    JSON.stringify([symbolIdToKey(from), symbolIdToKey(to)]);
  const usesOf = lookupBy(edgeUses, ({ edge }) =>
    edge.resolved ? pairKey(edge.from, edge.to) : undefined,
  );

  return (from, to) => {
    const found = usesOf(pairKey(from.symbol, to.symbol));

    return found.length > 0 && found.every(({ uses }) => isOldUse([from, to], uses));
  };
}

export function storyTrees(
  walkthrough: Walkthrough,
  stories: readonly ReviewStory[],
  notesOf: (code: CodeRef) => CardNotes,
): StoryTree[] {
  const { stories: shown, edgeUses } = walkthrough;
  const refTo = codeRefs(stories, walkthrough);
  const lookups = {
    refTo,
    notesOf,
    isOnlyUsedByOldCode: usedOnlyByOldCode(edgeUses),
    usesFrom: usesByStart(edgeUses, refTo),
  };

  return stories.map((story) => {
    const nodes = readingOrder(story.number, shown[story.number - 1]?.steps ?? [], lookups);

    return { story, nodes, others: otherLinks(nodes, lookups) };
  });
}
