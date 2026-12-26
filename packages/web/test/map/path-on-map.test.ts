import type { ReviewPackage, SymbolId } from '@diffthread/core/types';
import { describe, expect, it } from 'vitest';
import { layoutOf, type Box, type MapLayout, type MapSizes } from '../../src/map/layout.js';
import { pathOnMap, type PathOnMap } from '../../src/map/path-on-map.js';
import { PathLineKind } from '../../src/map/path-ways.js';
import { codeKey, codeOf, type CodeRef } from '../../src/model/code-refs.js';
import { PickedKind, type CodePath } from '../../src/model/paths.js';
import { reviewOf, type Review } from '../../src/model/review.js';
import { MapNodeKind, type StoryTree } from '../../src/model/story-tree.js';
import { FIXTURE_NAMES, walkthroughOfFixture } from '../helpers/fixtures.js';
import {
  fullStep,
  modified,
  packageOf,
  sharedStep,
  story,
  symbolAt,
  unchanged,
} from '../helpers/review-package.js';
import { linksBetween } from '../helpers/linked.js';

const at = (name: string): SymbolId => symbolAt('src/a.ts', name);
const step = (name: string, depth: number) => fullStep(modified(at(name)), depth);

const linked = linksBetween(at);

const SIZES: MapSizes = {
  isOpen: () => true,
  ofCard: () => ({ width: 200, height: 40 }),
  ofClosed: () => ({ width: 300, height: 80 }),
};

interface Shown {
  layout: MapLayout;
  pathFrom: (name: string) => PathOnMap;
  /** Of a link, between code with a card. */
  pathOf: (from: string, to: string) => PathOnMap;
  pathOfCircle: (...names: string[]) => PathOnMap;
}

function mapOf(
  stories: ReviewPackage['walkthrough']['stories'],
  links: readonly string[],
  open?: readonly number[],
): Shown {
  const context = { symbols: [unchanged(at('log'), 3)], edges: [], frontier: [] };
  const review = reviewOf(packageOf({ stories, context, edgeUses: linked(...links) }));
  const isOpen = (number: number): boolean => open?.includes(number) ?? true;
  const layout = layoutOf(review.trees, { ...SIZES, isOpen });
  const pieces = review.stories.flatMap((found) => found.pieces);
  const nodes = review.trees.flatMap((tree) => tree.nodes);

  const codeNamed = (name: string): CodeRef => {
    const node = nodes.find(({ code }) => code.symbol.qualifiedName === name);

    if (node === undefined) {
      throw new Error(`No card is for ${name}.`);
    }

    return node.code;
  };

  return {
    layout,
    pathOf: (from, to) =>
      pathOnMap(
        layout,
        review.pathOf({ kind: PickedKind.link, from: codeNamed(from), to: codeNamed(to) }),
      ),
    pathOfCircle: (...names) =>
      pathOnMap(layout, review.pathOf({ kind: PickedKind.circle, circle: names.map(codeNamed) })),
    pathFrom: (name) => {
      const piece = pieces.find(({ change }) => change.symbol.qualifiedName === name);

      if (piece === undefined) {
        throw new Error(`No story shows ${name}.`);
      }

      return pathOnMap(layout, review.pathOf({ kind: PickedKind.code, code: codeOf(piece) }));
    },
  };
}

const linesOf = ({ lines }: PathOnMap): string[] =>
  lines.map(({ kind, isOldUse, line }) => `${kind}${isOldUse ? ' old' : ''} ${line}`);

const idsOf = ({ cards }: PathOnMap): string[] => [...cards].sort();

describe('a path in one open story', () => {
  const { layout, pathFrom } = mapOf(
    [story(modified(at('a')), step('b', 1), step('c', 2), step('d', 1))],
    ['a > b', 'b > c', 'a > c', 'a - d'],
  );
  const [shown] = layout.stories;

  it('has its cards and each line between them that the map has, with other links and old ones', () => {
    const path = pathFrom('c');

    expect(idsOf(path)).toEqual(['1-0', '1-1', '1-2']);
    expect(path.lines.map(({ line, head }) => [line, head])).toEqual(
      [...(shown?.steps.slice(0, 2) ?? []), ...(shown?.others ?? [])].map(({ line, head }) => [
        line,
        head,
      ]),
    );
    expect(pathFrom('d').lines).toEqual([
      expect.objectContaining({ line: shown?.steps[2]?.line, isOldUse: true }),
    ]);
  });

  it('leaves out a line between two of its cards that the path doesn’t follow', () => {
    expect(linesOf(pathFrom('b'))).toEqual(['link M224 78H280', 'link M488 78H544']);
  });

  it('has the line of the story also when that leads from a shared template to what uses it', () => {
    const shared = mapOf([story(modified(at('a')), step('b', 1))], ['a ~ b']);

    expect(shared.pathFrom('a').lines.map(({ line, head }) => ({ line, head }))).toEqual(
      shared.layout.stories.flatMap(({ steps }) => steps.map(({ line, head }) => ({ line, head }))),
    );
  });

  it('has a line of its own for a link against the one that the map has', () => {
    const both = mapOf([story(modified(at('a')), step('b', 1))], ['a > b', 'b > a']);

    expect(linesOf(both.pathOf('a', 'b'))).toEqual(['link M224 78H280']);
    expect(linesOf(both.pathOf('b', 'a'))).toEqual(['link M488 88C560 128 -56 128 16 88']);
  });

  it('says how many pieces of the story are on it', () => {
    expect([...pathFrom('d').piecesIn]).toEqual([[1, 2]]);
  });
});

describe('a path into another story', () => {
  const STORIES = [
    story(modified(at('a')), sharedStep(at('c'), 1), step('x', 1)),
    story(modified(at('b')), step('c', 1), step('d', 2)),
  ];
  const LINKS = ['a > c', 'a > x', 'b > c', 'c > d'];

  it('goes from the card to the tag, from the tag to the card it stands for, and on from there', () => {
    const { pathFrom } = mapOf(STORIES, LINKS);
    const path = pathFrom('a');

    expect(idsOf(path)).toEqual(['1-0', '1-1', '1-2', '2-1', '2-2']);
    expect(linesOf(path)).toEqual([
      'link M224 78H280',
      'link M224 78H248Q256 78 256 86V126Q256 134 264 134H280',
      'link M488 280H544',
      'same-code M488 88C560 88 208 290 280 290',
    ]);
    expect([...path.piecesIn]).toEqual([
      [1, 2],
      [2, 2],
    ]);
  });

  it('has no tag that it doesn’t come through', () => {
    const { pathFrom } = mapOf(STORIES, LINKS);

    expect(idsOf(pathFrom('b'))).toEqual(['2-0', '2-1', '2-2']);
    expect(linesOf(pathFrom('b'))).toEqual(['link M224 280H280', 'link M488 280H544']);
  });

  it('ends at the box of a story that is closed, once', () => {
    const { layout, pathFrom } = mapOf(STORIES, [...LINKS, 'x > d'], [1]);
    const path = pathFrom('a');
    const [, closed] = layout.stories;

    expect(closed).toMatchObject({ isOpen: false, x: 0, y: 202, width: 300, height: 80 });
    expect(idsOf(path)).toEqual(['1-0', '1-1', '1-2']);
    expect(path.lines.slice(-2).map(({ kind, head }) => `${kind} ${head}`)).toEqual([
      'same-code M0 252l-9 -5v10z',
      'link M0 252l-9 -5v10z',
    ]);
    expect([...path.piecesIn]).toEqual([
      [1, 2],
      [2, 2],
    ]);
  });

  it('is one line between two closed stories, however many links there are', () => {
    const { pathFrom } = mapOf(STORIES, [...LINKS, 'x > d', 'a > d'], []);

    expect(linesOf(pathFrom('a'))).toEqual(['link M300 50C312 50 304 50 316 50']);
    expect(idsOf(pathFrom('a'))).toEqual([]);
  });

  it('is an old one between closed stories only when no link of the new code is', () => {
    const onlyOld = mapOf(STORIES, ['a - c'], []);
    const both = mapOf(STORIES, ['a - c', 'x > d', 'a > x'], []);

    expect(onlyOld.pathFrom('a').lines.map(({ isOldUse }) => isOldUse)).toEqual([true]);
    expect(both.pathFrom('a').lines.map(({ isOldUse }) => isOldUse)).toEqual([false]);
  });

  it('goes straight to the card when the story has no tag for it', () => {
    const { pathFrom } = mapOf(STORIES, ['x > d', 'd > a']);

    expect(linesOf(pathFrom('d'))).toEqual([
      'link M488 144C520 144 512 290 544 290',
      'link M752 290C824 290 -56 88 16 88',
    ]);
  });
});

describe('the closed stories of a path', () => {
  it('are those with a card for a changed piece on it, or for its unchanged code', () => {
    const changes = [
      story(modified(at('a'))),
      story(modified(at('x')), { ...step('c', 1), via: [at('log')] }),
      story(modified(at('y'))),
    ];
    const links = ['log > a', 'x > log', 'log > c'];
    const closed = mapOf(changes, links, [1]);
    const allOpen = mapOf(changes, links);

    expect([...closed.pathFrom('a').closedStories]).toEqual([2]);
    expect([...closed.pathOf('log', 'a').closedStories]).toEqual([2]);
    expect([...allOpen.pathFrom('a').closedStories]).toEqual([]);
  });

  it('are the same whatever other story is open, but a line goes to the card in the open one', () => {
    const changes = [
      story(modified(at('a')), { ...step('b', 1), via: [at('log')] }),
      story(modified(at('c')), { ...step('d', 1), via: [at('log')] }),
    ];
    const links = ['a > log', 'log > a', 'log > b', 'c > log', 'log > d'];
    const closedStories = [[], [1], [2]].map((open) => [
      ...mapOf(changes, links, open).pathOfCircle('a', 'log', 'a').closedStories,
    ]);

    expect(closedStories).toEqual([[1, 2], [2], [1]]);
    expect(mapOf(changes, links, [1]).pathFrom('b').lines).toHaveLength(4);
  });
});

describe('a line to code that has a card in several stories', () => {
  const changes = [
    story(modified(at('a')), { ...step('b', 1), via: [at('log')] }),
    story(modified(at('c')), { ...step('d', 1), via: [at('log')] }),
    story(modified(at('x'))),
  ];
  const links = ['a > log', 'log > b', 'c > log', 'log > d', 'x > log'];

  const storyAtEnd = (open?: readonly number[]): number | undefined => {
    const { layout, pathOf } = mapOf(changes, links, open);
    const below = layout.stories.at(-1)?.y ?? NaN;
    const [fromLast] = pathOf('x', 'log').lines.filter(
      ({ line }) => Number(/^M[-\d.]+ ([-\d.]+)/u.exec(line)?.[1]) > below,
    );
    const end = Number(/^M[-\d.]+ ([-\d.]+)/u.exec(fromLast?.head ?? '')?.[1]);

    return layout.stories.find(({ y, height }) => end > y && end < y + height)?.tree.story.number;
  };

  it('goes to the first of them when none is in its own story, open ones before closed ones', () => {
    expect(storyAtEnd()).toBe(1);
    expect(storyAtEnd([2, 3])).toBe(2);
    expect(storyAtEnd([3])).toBe(1);
  });
});

describe('a path through unchanged code', () => {
  it('goes over its card when the story has one', () => {
    const { pathFrom } = mapOf(
      [story(modified(at('a')), { ...step('b', 1), via: [at('log')] })],
      ['a > log', 'log > b'],
    );
    const path = pathFrom('a');

    expect(idsOf(path)).toEqual(['1-0', '1-1', '1-2']);
    expect(path.lines.map(({ kind }) => kind)).toEqual([PathLineKind.link, PathLineKind.link]);
    expect([path.withoutCard, [...path.piecesIn]]).toEqual([0, [[1, 2]]]);
  });

  it('is one line past code without a card, and says how much of that there is', () => {
    const { pathFrom } = mapOf(
      [story(modified(at('a')), step('b', 1), step('c', 1))],
      ['a > b', 'a > log', 'log > deep', 'deep > b', 'log > c', 'deep > log'],
    );
    const path = pathFrom('a');

    expect(linesOf(path)).toEqual([
      'link M224 78H280',
      'through M224 88C256 88 248 144 280 144',
      'through M224 88C256 88 248 88 280 88',
    ]);
    expect(path.withoutCard).toBe(2);
  });

  it('is an old way when each way there has a use that only the old code had', () => {
    const { pathFrom } = mapOf(
      [story(modified(at('a')), step('b', 1), step('c', 1))],
      ['a > log', 'log - b', 'log > c', 'a - deep', 'deep > c'],
    );

    expect(pathFrom('a').lines.map(({ kind, isOldUse }) => [kind, isOldUse])).toEqual([
      [PathLineKind.through, true],
      [PathLineKind.through, false],
    ]);
  });

  it('goes past code without a card to the card in the same story, when more stories have one', () => {
    const { layout, pathFrom } = mapOf(
      [
        story(modified(at('a')), { ...step('b', 1), via: [at('log')] }),
        story(modified(at('c')), { ...step('d', 1), via: [at('log')] }),
      ],
      ['c > deep', 'deep > log', 'log > d'],
    );
    const top = layout.stories[1]?.y ?? NaN;
    const [past] = pathFrom('c').lines.filter(({ kind }) => kind === PathLineKind.through);
    const height = Number(/^M[-\d.]+ ([-\d.]+)/u.exec(past?.head ?? '')?.[1]);

    expect(height).toBeGreaterThan(top);
  });

  it('lights each card of it, in every story that has one', () => {
    const { pathFrom } = mapOf(
      [
        story(modified(at('a')), { ...step('b', 1), via: [at('log')] }),
        story(modified(at('c')), { ...step('d', 1), via: [at('log')] }),
      ],
      ['a > log', 'log > b', 'c > log', 'log > d'],
    );

    expect(idsOf(pathFrom('a'))).toEqual(['1-0', '1-1', '1-2', '2-1', '2-2']);
    expect(pathFrom('a').lines).toHaveLength(3);
  });
});

interface PlacedCode extends Box {
  code: CodeRef;
}

function codeOnMap({ stories }: MapLayout): PlacedCode[] {
  return stories.flatMap(({ x, y, cards }) =>
    cards.map((card) => ({ ...card, x: x + card.x, y: y + card.y, code: card.node.code })),
  );
}

/**
 * The links whose two cards are on the map without a line from the one to the other. Only the line
 * for the use of a shared file, which has no place, goes against the link.
 */
function withoutLine(layout: MapLayout, path: CodePath): string[] {
  const placed = codeOnMap(layout);
  const isAt = ([x, y]: readonly [number, number], edge: number, card: PlacedCode): boolean =>
    x === edge && y >= card.y && y <= card.y + card.height;
  const drawn = pathOnMap(layout, path).lines.map(({ line, head }) => {
    const [x1 = NaN, y1 = NaN] = (/^M([-\d.]+) ([-\d.]+)/u.exec(line) ?? []).slice(1).map(Number);
    const [x2 = NaN, y2 = NaN] = (/^M([-\d.]+) ([-\d.]+)/u.exec(head) ?? []).slice(1).map(Number);

    return {
      from: placed.find((card) => isAt([x1, y1], card.x + card.width, card))?.code,
      to: placed.find((card) => isAt([x2, y2], card.x, card))?.code,
    };
  });
  const isDrawn = (from: CodeRef, to: CodeRef): boolean =>
    drawn.some(
      (line) =>
        line.from !== undefined &&
        line.to !== undefined &&
        codeKey(line.from) === codeKey(from) &&
        codeKey(line.to) === codeKey(to),
    );
  const hasCard = (code: CodeRef): boolean =>
    placed.some((card) => codeKey(card.code) === codeKey(code));

  return path.links
    .filter(({ from, to }) => hasCard(from) && hasCard(to))
    .filter(
      ({ from, to, places }) => !isDrawn(from, to) && !(places.length === 0 && isDrawn(to, from)),
    )
    .map(({ from, to }) => `${from.symbol.qualifiedName} > ${to.symbol.qualifiedName}`);
}

function pathsFromCards({ trees, pathOf }: Review): CodePath[] {
  return trees
    .flatMap(({ nodes }) => nodes)
    .filter(({ kind }) => kind !== MapNodeKind.tag)
    .map(({ code }) => pathOf({ kind: PickedKind.code, code }));
}

describe('the paths of a change', () => {
  it.each(FIXTURE_NAMES)('have a line for each link between two cards of %s', (name) => {
    const review = reviewOf(packageOf(walkthroughOfFixture(name)));
    const layout = layoutOf(review.trees, SIZES);

    expect(pathsFromCards(review).flatMap((path) => withoutLine(layout, path))).toEqual([]);
  });

  it.each(FIXTURE_NAMES)('of a story hold each of its cards, tags and lines, in %s', (name) => {
    const { trees, pathOf } = reviewOf(packageOf(walkthroughOfFixture(name)));

    const missingOf = (tree: StoryTree): string[] => {
      const layout = layoutOf([tree], SIZES);
      const { cards, lines } = pathOnMap(
        layout,
        pathOf({ kind: PickedKind.story, story: tree.story }),
      );
      const drawn = new Set(lines.map(({ line }) => line));

      return [
        ...tree.nodes.flatMap(({ id }) => (cards.has(id) ? [] : [id])),
        ...layout.stories
          .flatMap(({ steps, others }) => [...steps, ...others])
          .flatMap(({ line }) => (drawn.has(line) ? [] : [line])),
      ];
    };

    expect(trees.flatMap(missingOf)).toEqual([]);
  });
});
