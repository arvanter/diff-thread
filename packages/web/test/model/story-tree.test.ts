import {
  EdgeKind,
  Side,
  StoryStepType,
  UnresolvedReason,
  type Edge,
  type EdgeUses,
  type StoryStep,
  type SymbolId,
} from '@diffthread/core/types';
import { describe, expect, it } from 'vitest';
import type { CardNotes } from '../../src/model/card-notes.js';
import { isRemoved } from '../../src/model/code-refs.js';
import { storiesOf } from '../../src/model/stories.js';
import {
  MapNodeKind,
  storyTrees,
  type MapLink,
  type MapNode,
  type StoryTree,
} from '../../src/model/story-tree.js';
import { FIXTURE_NAMES, walkthroughOfFixture } from '../helpers/fixtures.js';
import {
  added,
  fullStep,
  gap,
  modified,
  removed,
  sharedStep,
  story,
  symbolAt,
  unchanged,
  useAt,
  walkthroughOf,
} from '../helpers/review-package.js';

const at = (name: string): SymbolId => symbolAt('src/a.ts', name);

const step = (name: string, depth: number, ...via: string[]): StoryStep => ({
  ...fullStep(modified(at(name)), depth),
  ...(via.length === 0 ? {} : { via: via.map(at) }),
});

const noNotes = (): CardNotes => ({ facts: [], gaps: [] });

function treesOf(...parts: Parameters<typeof walkthroughOf>): StoryTree[] {
  const walkthrough = walkthroughOf(...parts);

  return storyTrees(walkthrough, storiesOf(walkthrough.stories), noNotes);
}

function treeOf(first: string, ...steps: StoryStep[]): StoryTree | undefined {
  return treesOf({ stories: [story(modified(at(first)), ...steps)] })[0];
}

const nameOf = ({ code }: MapNode): string =>
  `${isRemoved(code) ? 'old ' : ''}${code.symbol.qualifiedName}`;

const placesIn = (tree: StoryTree | undefined): string[] =>
  (tree?.nodes ?? []).map((node) => {
    const { column, from, kind, row } = node;
    const reader = from === undefined ? '' : ` from ${nameOf(from)}`;

    return `${nameOf(node)} ${kind} ${String(column)},${String(row)}${reader}`;
  });

const othersIn = (tree: StoryTree | undefined): string[] =>
  (tree?.others ?? []).map(({ from, to }) => `${nameOf(from)} > ${nameOf(to)}`);

const uses = (from: string, to: string, kind: EdgeKind = EdgeKind.call): EdgeUses => ({
  edge: { resolved: true, from: at(from), to: at(to), kind },
  uses: [useAt(3)],
});

const oldUses = (from: string, to: string): EdgeUses => ({
  ...uses(from, to),
  uses: [useAt(3, { side: Side.base })],
});

describe('the cards of a story', () => {
  it('puts the first piece read from a card level with it, and each later one on a new row below', () => {
    const tree = treeOf('a', step('b', 1), step('c', 2), step('d', 2), step('e', 1), step('f', 2));

    expect(placesIn(tree)).toEqual([
      'a changed 0,0',
      'b changed 1,0 from a',
      'c changed 2,0 from b',
      'd changed 2,1 from b',
      'e changed 1,2 from a',
      'f changed 2,2 from e',
    ]);
  });

  it('gives each unchanged piece on the way a card, and counts the columns from it', () => {
    const tree = treeOf('a', step('b', 1, 'u', 'v'), step('c', 2), step('d', 1));

    expect(placesIn(tree)).toEqual([
      'a changed 0,0',
      'u unchanged 1,0 from a',
      'v unchanged 2,0 from u',
      'b changed 3,0 from v',
      'c changed 4,0 from b',
      'd changed 1,1 from a',
    ]);
  });

  it('shares unchanged code between pieces read right after each other from one card', () => {
    const tree = treeOf('a', step('b', 1, 'u'), step('c', 1, 'u', 'v'), step('d', 1, 'u', 'v'));

    expect(placesIn(tree)).toEqual([
      'a changed 0,0',
      'u unchanged 1,0 from a',
      'b changed 2,0 from u',
      'v unchanged 2,1 from u',
      'c changed 3,1 from v',
      'd changed 3,2 from v',
    ]);
  });

  it('gives unchanged code another card where it is passed again from elsewhere or later', () => {
    const tree = treeOf('a', step('b', 1, 'u'), step('c', 2, 'u'), step('d', 1), step('e', 1, 'u'));

    expect(placesIn(tree)).toEqual([
      'a changed 0,0',
      'u unchanged 1,0 from a',
      'b changed 2,0 from u',
      'u unchanged 3,0 from b',
      'c changed 4,0 from u',
      'd changed 1,1 from a',
      'u unchanged 1,2 from a',
      'e changed 2,2 from u',
    ]);
  });

  it('shows a piece of another story as a tag in its place, which stands for its card there', () => {
    const shared = { ...sharedStep(at('money'), 1), via: [at('u')] };
    const [first, second] = treesOf({
      stories: [story(modified(at('a')), shared, step('b', 1)), story(modified(at('money')))],
    });

    expect(placesIn(first)).toEqual([
      'a changed 0,0',
      'u unchanged 1,0 from a',
      'money tag 2,0 from u',
      'b changed 1,1 from a',
    ]);
    expect(first?.nodes[2]?.code.piece).toBe(second?.nodes[0]?.code.piece);
    expect(second?.nodes[0]?.code.piece?.storyNumber).toBe(2);
  });

  it('gives a name that was removed and added again two cards, and reads on from the one that uses it', () => {
    const [tree] = treesOf({
      stories: [
        story(
          modified(at('a')),
          fullStep(removed(at('b')), 1),
          fullStep(added(at('b')), 1),
          step('new', 2),
          step('gone', 2, 'u'),
          step('both', 2),
        ),
      ],
      edgeUses: [
        uses('b', 'new'),
        oldUses('b', 'u'),
        oldUses('b', 'both'),
        uses('b', 'both', EdgeKind.typeUsage),
      ],
    });

    expect(placesIn(tree)).toEqual([
      'a changed 0,0',
      'old b changed 1,0 from a',
      'b changed 1,1 from a',
      'new changed 2,1 from b',
      'u unchanged 2,0 from old b',
      'gone changed 3,0 from u',
      'both changed 2,2 from b',
    ]);
  });

  it('reads on from the added one of two cards when no use says which', () => {
    const [tree] = treesOf({
      stories: [
        story(
          modified(at('a')),
          fullStep(removed(at('b')), 1),
          fullStep(added(at('b')), 1),
          step('c', 2),
        ),
      ],
    });

    expect(placesIn(tree).at(-1)).toBe('c changed 2,1 from b');
  });

  it('gives every card of the map an id of its own', () => {
    const ids = treesOf({
      stories: [story(modified(at('a')), step('b', 1)), story(modified(at('c')), step('d', 1))],
    }).flatMap(({ nodes }) => nodes.map(({ id }) => id));

    expect(new Set(ids).size).toBe(4);
  });

  it('reads removed code from the removed card of a name that was added again', () => {
    const [tree] = treesOf({
      stories: [
        story(
          removed(at('a')),
          fullStep(added(at('a'))),
          fullStep(removed(at('b')), 1),
          fullStep(added(at('b')), 1),
        ),
      ],
      edgeUses: [uses('a', 'b')],
    });

    expect(placesIn(tree)).toEqual([
      'old a changed 0,0',
      'a changed 0,1',
      'old b changed 1,0 from old a',
      'b changed 1,1 from a',
    ]);
  });

  it('can’t have a tag for a piece that no story shows in full', () => {
    expect(() => treeOf('a', sharedStep(at('gone'), 1))).toThrow('No story shows gone in full.');
  });

  it('gives each card what there is to say about its code, and a tag nothing', () => {
    const walkthrough = walkthroughOf({
      stories: [
        story(modified(at('a')), sharedStep(at('money'), 1), step('b', 1, 'u')),
        story(modified(at('money'))),
      ],
    });
    const trees = storyTrees(walkthrough, storiesOf(walkthrough.stories), ({ symbol }) => ({
      facts: [],
      gaps: [`about ${symbol.qualifiedName}`],
    }));

    expect(trees.flatMap(({ nodes }) => nodes.map(({ notes }) => notes.gaps))).toEqual([
      ['about a'],
      [],
      ['about u'],
      ['about b'],
      ['about money'],
    ]);
  });
});

describe('the links outside the reading order', () => {
  it('are the ones between cards of a story, each pair once', () => {
    const [tree] = treesOf({
      stories: [story(modified(at('a')), step('b', 1), step('c', 2), step('d', 1, 'u'))],
      edgeUses: [
        uses('a', 'b'),
        uses('a', 'b', EdgeKind.typeUsage),
        uses('a', 'c'),
        uses('a', 'c', EdgeKind.typeUsage),
        uses('c', 'a'),
        uses('d', 'c'),
        uses('d', 'd'),
        uses('d', 'elsewhere'),
        { edge: gap(at('d'), 'x', UnresolvedReason.noSymbol), uses: [useAt(3)] },
      ],
    });

    expect(othersIn(tree)).toEqual(['a > c', 'c > a', 'd > c']);
  });

  it('include unchanged code on the map, at its first card', () => {
    const [tree] = treesOf({
      stories: [story(modified(at('a')), step('b', 1, 'u'), step('d', 1), step('c', 1, 'u'))],
      context: { symbols: [unchanged(at('u'), 5)], edges: [], frontier: [] },
      edgeUses: [uses('a', 'u'), uses('u', 'b'), uses('u', 'c'), uses('b', 'u'), uses('u', 'd')],
    });

    expect(othersIn(tree)).toEqual(['b > u', 'u > d']);
    expect(tree?.others[0]?.to).toBe(tree?.nodes[1]);
  });

  it('can go to the tag of another story’s piece, but never start there', () => {
    const [tree] = treesOf({
      stories: [
        story(modified(at('a')), sharedStep(at('money'), 1), step('b', 1)),
        story(removed(at('money')), fullStep(added(at('money')))),
      ],
      edgeUses: [uses('a', 'money'), oldUses('b', 'money'), uses('money', 'b'), uses('money', 'a')],
    });

    expect(othersIn(tree)).toEqual(['b > money']);
    expect(tree?.others[0]?.to).toBe(tree?.nodes[1]);
  });

  it('start and end at the removed card for a use in the old code', () => {
    const [tree] = treesOf({
      stories: [story(removed(at('a')), fullStep(added(at('a'))), step('b', 1), step('c', 2))],
      edgeUses: [uses('a', 'b'), oldUses('a', 'c'), oldUses('c', 'a'), uses('b', 'a')],
    });

    expect(othersIn(tree)).toEqual(['old a > c', 'c > old a', 'b > a']);
  });
});

describe('a use that only the old code had', () => {
  const oldLinksIn = (tree: StoryTree | undefined): string[] => [
    ...(tree?.nodes ?? []).flatMap((node) =>
      node.isOldUse && node.from !== undefined ? [`${nameOf(node.from)} > ${nameOf(node)}`] : [],
    ),
    ...(tree?.others ?? []).flatMap(({ from, to, isOldUse }) =>
      isOldUse ? [`other ${nameOf(from)} > ${nameOf(to)}`] : [],
    ),
  ];

  it('is told apart from one that is still there, in the reading order and outside it', () => {
    const [tree] = treesOf({
      stories: [
        story(modified(at('a')), fullStep(removed(at('gone')), 1), step('b', 1), step('c', 2)),
      ],
      edgeUses: [
        oldUses('a', 'gone'),
        uses('a', 'b'),
        oldUses('b', 'c'),
        uses('b', 'c', EdgeKind.typeUsage),
        oldUses('c', 'gone'),
        uses('c', 'a'),
      ],
    });

    expect(oldLinksIn(tree)).toEqual(['a > old gone', 'other c > old gone']);
  });

  it('is every use by removed code, also when the code that took its name has the same one', () => {
    const [tree] = treesOf({
      stories: [story(removed(at('a')), fullStep(added(at('a'))), step('b', 1))],
      edgeUses: [
        uses('a', 'b'),
        { ...oldUses('a', 'b'), edge: uses('a', 'b', EdgeKind.typeUsage).edge },
      ],
    });

    expect(placesIn(tree).at(-1)).toBe('b changed 1,1 from a');
    expect(oldLinksIn(tree)).toEqual(['other old a > b']);
  });

  it('is one of a shared file that is gone, or by code that is gone', () => {
    const [first, second] = treesOf({
      stories: [
        story(modified(at('shared')), step('a', 1), fullStep(removed(at('b')), 1)),
        story(removed(at('gone')), step('c', 1)),
      ],
      edgeUses: [
        { ...uses('shared', 'a'), uses: [] },
        { ...uses('shared', 'b'), uses: [] },
        { ...uses('gone', 'c'), uses: [] },
      ],
    });

    expect(oldLinksIn(first)).toEqual(['shared > old b']);
    expect(oldLinksIn(second)).toEqual(['old gone > c']);
  });

  it('is what a changed piece had with code that the change removed', () => {
    const walkthrough = walkthroughOfFixture('no-changed-line');
    const trees = storyTrees(walkthrough, storiesOf(walkthrough.stories), noNotes);

    expect(trees.flatMap(oldLinksIn)).toEqual(['register > old checkEmail']);
    expect(trees.flatMap(placesIn).filter((card) => card.endsWith('from register'))).toEqual([
      'checkPhone changed 1,0 from register',
      'old checkEmail changed 1,1 from register',
    ]);
  });
});

describe('the cards of a fixture', () => {
  it.each(FIXTURE_NAMES)(
    'are the steps of %s in order, each with its unchanged code before it',
    (name) => {
      const walkthrough = walkthroughOfFixture(name);
      const trees = storyTrees(walkthrough, storiesOf(walkthrough.stories), noNotes);

      const shown = trees.map(({ nodes }) =>
        nodes
          .filter(({ kind }) => kind !== MapNodeKind.unchanged)
          .map((node) => {
            const way: SymbolId[] = [];

            for (let { from } = node; from?.kind === MapNodeKind.unchanged; from = from.from) {
              way.unshift(from.code.symbol);
            }

            return { symbol: node.code.symbol, isTag: node.kind === MapNodeKind.tag, way };
          }),
      );

      expect(shown).toEqual(
        walkthrough.stories.map(({ steps }) =>
          steps.map((item) => ({
            symbol: item.type === StoryStepType.full ? item.step.symbolChange.symbol : item.symbol,
            isTag: item.type === StoryStepType.sharedRef,
            way: item.via ?? [],
          })),
        ),
      );
    },
  );

  it.each(FIXTURE_NAMES)('of %s are each linked to the code that uses them', (name) => {
    const walkthrough = walkthroughOfFixture(name);
    const isUse = ({ from, to }: Pick<MapLink, 'from' | 'to'>): boolean =>
      walkthrough.edgeUses.some(
        ({ edge }) =>
          edge.resolved &&
          sameSymbol(edge.from, from.code.symbol) &&
          sameSymbol(edge.to, to.code.symbol),
      );

    const links = storyTrees(walkthrough, storiesOf(walkthrough.stories), noNotes).flatMap(
      ({ nodes }) =>
        nodes.flatMap((node) => (node.from === undefined ? [] : [{ from: node.from, to: node }])),
    );
    const readSteps = walkthrough.stories.flatMap(({ steps }) =>
      steps.filter(({ depth }) => depth > 0),
    );

    expect(links.length).toBeGreaterThanOrEqual(readSteps.length);
    expect(links.filter((link) => !isUse(link))).toEqual([]);
  });
});

function sameSymbol(left: Edge['from'], right: SymbolId): boolean {
  return left.filePath === right.filePath && left.qualifiedName === right.qualifiedName;
}
