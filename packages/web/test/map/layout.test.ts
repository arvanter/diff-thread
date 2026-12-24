import type { ReviewPackage } from '@diffthread/core/types';
import { describe, expect, it } from 'vitest';
import { closedSize } from '../../src/map/box-text.js';
import { CardMode, cardSize, cardText } from '../../src/map/card-text.js';
import {
  drawAcross,
  drawFacing,
  layoutOf,
  type Box,
  type MapLayout,
  type MapSizes,
  type PlacedCard,
} from '../../src/map/layout.js';
import { storyWarnings } from '../../src/model/facts.js';
import { reviewOf } from '../../src/model/review.js';
import type { StoryTree } from '../../src/model/story-tree.js';
import { bigChange } from '../helpers/big-change.js';
import { FIXTURE_NAMES, walkthroughOfFixture } from '../helpers/fixtures.js';
import {
  call,
  fullStep,
  modified,
  packageOf,
  sharedStep,
  story,
  symbolAt,
  useAt,
} from '../helpers/review-package.js';

const at = (name: string) => symbolAt('src/a.ts', name);
const step = (name: string, depth: number) => fullStep(modified(at(name)), depth);

function treesOf(...stories: ReviewPackage['walkthrough']['stories']): StoryTree[] {
  return reviewOf(
    packageOf({
      stories,
      edgeUses: [
        { edge: call(at('a'), at('c')), uses: [useAt(3)] },
        { edge: call(at('c'), at('d')), uses: [useAt(4)] },
      ],
    }),
  ).trees;
}

const SIZES: MapSizes = {
  isOpen: () => true,
  ofCard: () => ({ width: 200, height: 40 }),
  ofClosed: () => ({ width: 300, height: 80 }),
};

const boxOf = ({ x, y, width, height }: Box): number[] => [x, y, width, height];

describe('the places on the map', () => {
  const trees = treesOf(
    story(modified(at('a')), step('b', 1), step('c', 2), sharedStep(at('d'), 1)),
    story(modified(at('d'))),
  );

  it('are columns and rows in the box of an open story, below its title', () => {
    const { stories, width, height } = layoutOf(trees, SIZES);

    expect(stories[0]?.cards.map(boxOf)).toEqual([
      [24, 56, 200, 40],
      [288, 56, 200, 40],
      [552, 56, 200, 40],
      [288, 112, 200, 40],
    ]);
    expect(stories.map(boxOf)).toEqual([
      [0, 0, 776, 176],
      [0, 196, 300, 120],
    ]);
    expect([width, height]).toEqual([776, 316]);
  });

  it('make a row as high as its tallest card, with the others at its middle', () => {
    const [first] = layoutOf(trees, {
      ...SIZES,
      ofCard: ({ code }) => ({
        width: 200,
        height: code.symbol.qualifiedName === 'b' ? 100 : 40,
      }),
    }).stories;

    expect(first?.cards.map(boxOf)).toEqual([
      [24, 86, 200, 40],
      [288, 56, 200, 100],
      [552, 86, 200, 40],
      [288, 172, 200, 40],
    ]);
  });

  it('put closed stories side by side, three in a row, and an open one on a row of its own', () => {
    const names = ['1', '2', '3', '4', '5', '6'];
    const { stories, width, height } = layoutOf(
      treesOf(...names.map((name) => story(modified(at(name))))),
      {
        ...SIZES,
        isOpen: (number) => number === 5,
        ofClosed: ({ story: { number } }) => ({ width: 300, height: number === 2 ? 100 : 80 }),
      },
    );

    expect(stories.map(({ x, y, isOpen }) => [x, y, isOpen])).toEqual([
      [0, 0, false],
      [320, 0, false],
      [640, 0, false],
      [0, 120, false],
      [0, 220, true],
      [0, 360, false],
    ]);
    expect(stories[0]?.cards).toEqual([]);
    expect([width, height]).toEqual([940, 440]);
  });

  it('are none without stories', () => {
    expect(layoutOf([], SIZES)).toEqual({ stories: [], width: 0, height: 0 });
  });
});

describe('the lines on the map', () => {
  const [first] = layoutOf(
    treesOf(story(modified(at('a')), step('b', 1), step('c', 2), step('d', 1))),
    SIZES,
  ).stories;

  it('go level to the first piece read from a card, and with two turns to a later one', () => {
    expect(first?.steps.map(({ line, head }) => [line, head])).toEqual([
      ['M224 76H280', 'M288 76l-9 -5v10z'],
      ['M488 76H544', 'M552 76l-9 -5v10z'],
      ['M224 76H248Q256 76 256 84V124Q256 132 264 132H280', 'M288 132l-9 -5v10z'],
    ]);
  });

  it('go as curves for the other links, lower on the card, and below it to a card level with it', () => {
    expect(first?.others.map(({ line, head }) => [line, head])).toEqual([
      ['M224 86C296 126 472 126 544 86', 'M552 86l-9 -5v10z'],
      ['M752 86C824 86 208 142 280 142', 'M288 142l-9 -5v10z'],
    ]);
  });

  it('are not there for a closed story', () => {
    const [closed] = layoutOf(treesOf(story(modified(at('a')), step('b', 1))), {
      ...SIZES,
      isOpen: () => false,
    }).stories;

    expect(closed).toMatchObject({ isOpen: false, cards: [], steps: [], others: [] });
  });
});

function overlaps(left: Box, right: Box): boolean {
  return (
    left.x < right.x + right.width &&
    right.x < left.x + left.width &&
    left.y < right.y + right.height &&
    right.y < left.y + left.height
  );
}

function overlapping(boxes: readonly Box[]): Box[][] {
  return boxes.flatMap((left, index) =>
    boxes.slice(index + 1).flatMap((right) => (overlaps(left, right) ? [[left, right]] : [])),
  );
}

function brokenByCard(card: PlacedCard, before: PlacedCard | undefined, story: Box): string[] {
  const { node, x, y, width, height } = card;
  const isInside =
    x >= 24 && y >= 56 && x + width + 24 <= story.width && y + height + 24 <= story.height;

  return [
    ...(isInside ? [] : ['a card is outside its story']),
    ...(node.row >= (before?.node.row ?? 0) ? [] : ['a card is above one read before it']),
    ...(node.from === undefined || node.column === node.from.column + 1
      ? []
      : ['a card is not right of the one that leads to it']),
  ];
}

function brokenRules({ stories }: MapLayout): string[] {
  return [
    ...overlapping(stories).map(() => 'two stories overlap'),
    ...stories.flatMap((story) => [
      ...overlapping(story.cards).map(() => 'two cards overlap'),
      ...story.cards.flatMap((card, index) => brokenByCard(card, story.cards[index - 1], story)),
    ]),
  ];
}

const OPENED = [
  { opened: 'every story', isOpen: () => true },
  { opened: 'no story', isOpen: () => false },
  { opened: 'every second story', isOpen: (number: number) => number % 2 === 0 },
];

const VIEWS = OPENED.flatMap(({ opened, isOpen }) =>
  Object.values(CardMode).map((mode) => ({
    name: `${mode} cards and ${opened} open`,
    mode,
    isOpen,
  })),
);

function layoutIn(
  reviewPackage: ReviewPackage,
  { mode, isOpen }: (typeof VIEWS)[number],
): MapLayout {
  const { trees, facts } = reviewOf(reviewPackage);

  return layoutOf(trees, {
    isOpen,
    ofCard: (node) => cardSize(cardText(node, mode), mode),
    ofClosed: ({ story: closed }) => closedSize(closed, storyWarnings(closed, facts).length),
  });
}

describe('a line across the map', () => {
  const box = (x: number, y: number): Box => ({ x, y, width: 200, height: 40 });

  it.each([
    { what: 'to the next box', to: box(256, 0) },
    { what: 'past a box at the same height', to: box(900, 0) },
    { what: 'to a box lower down', to: box(900, 400) },
    { what: 'back', to: box(-600, 0) },
  ])('has its middle halfway on the line: $what', ({ to }) => {
    const { line, middle } = drawAcross(box(0, 0), to);
    const [x1, y1, x2, y2, x3, y3, x4, y4] = (line.match(/-?[\d.]+/gu) ?? []).map(Number) as [
      ...[number, number, number, number],
      ...[number, number, number, number],
    ];

    expect(middle.x).toBeCloseTo((x1 + 3 * x2 + 3 * x3 + x4) / 8);
    expect(middle.y).toBeCloseTo((y1 + 3 * y2 + 3 * y3 + y4) / 8);
  });

  it('goes below the boxes between two at the same height, also on the way back', () => {
    expect(drawAcross(box(0, 0), box(256, 0)).middle.y).toBe(30);
    expect(drawAcross(box(0, 0), box(900, 0)).middle.y).toBe(60);
    expect(drawAcross(box(0, 0), box(-600, 0)).middle.y).toBe(60);
  });
});

describe('the map of a change', () => {
  it.each(FIXTURE_NAMES)('keeps the cards and stories of %s apart, inside and in order', (name) => {
    const walkthrough = walkthroughOfFixture(name);

    for (const view of VIEWS) {
      const layout = layoutIn(packageOf(walkthrough), view);

      expect(layout.stories).toHaveLength(walkthrough.stories.length);
      expect(brokenRules(layout)).toEqual([]);
    }
  });

  it.each(VIEWS)('does so for 135 changed and 210 unchanged pieces, with $name', (view) => {
    const layout = layoutIn(bigChange(), view);
    const shown = layout.stories.filter(({ isOpen }) => isOpen).length;

    expect(layout.stories).toHaveLength(15);
    expect(layout.stories.flatMap(({ cards }) => cards).length).toBeGreaterThanOrEqual(shown * 23);
    expect(brokenRules(layout)).toEqual([]);
  });

  it('is the same each time', () => {
    const [view] = VIEWS;

    expect(view && layoutIn(bigChange(), view)).toEqual(view && layoutIn(bigChange(), view));
  });
});

describe('a line between folders, or between cards in them', () => {
  const box = (x: number, y: number): Box => ({ x, y, width: 100, height: 40 });

  const endsOf = (from: Box, to: Box): (string | undefined)[] => {
    const { line, head } = drawFacing(from, to);

    return [/^M[^C]*/u.exec(line)?.[0], head];
  };

  it('joins the sides that face each other', () => {
    expect(endsOf(box(0, 0), box(300, 0))).toEqual(['M100 20', 'M300 20l-9 -5v10z']);
    expect(endsOf(box(300, 0), box(0, 0))).toEqual(['M300 30', 'M100 30l9 -5v10z']);
  });

  it('does so for two boxes that touch', () => {
    expect(endsOf(box(0, 0), box(100, 0))).toEqual(['M100 20', 'M100 20l-9 -5v10z']);
    expect(endsOf(box(100, 0), box(0, 0))).toEqual(['M100 30', 'M100 30l9 -5v10z']);
  });

  it('goes below the boxes between two at the same height, to the right and to the left', () => {
    expect(drawFacing(box(0, 0), box(200, 0)).middle.y).toBe(20);
    expect(drawFacing(box(0, 0), box(900, 0)).middle.y).toBe(50);
    expect(drawFacing(box(200, 0), box(0, 0)).middle.y).toBe(30);
    expect(drawFacing(box(900, 0), box(0, 0)).middle.y).toBe(60);
  });

  it('goes along the left of two boxes above each other', () => {
    expect(endsOf(box(0, 0), box(40, 200))).toEqual(['M0 20', 'M40 220l-9 -5v10z']);
    expect(endsOf(box(40, 200), box(0, 0))).toEqual(['M40 230', 'M0 30l-9 -5v10z']);
  });

  it('keeps the ways there and back apart along the left, so that each can be pressed', () => {
    const [down, up] = [
      drawFacing(box(0, 0), box(0, 56)).middle,
      drawFacing(box(0, 56), box(0, 0)).middle,
    ];

    expect(Math.abs(down.x - up.x)).toBeGreaterThanOrEqual(14);
  });

  it('is halfway on its line, whichever way that goes', () => {
    expect(drawFacing(box(0, 0), box(300, 100)).middle.x).toBe(196);
    expect(drawFacing(box(300, 0), box(0, 100)).middle.x).toBe(204);
    expect(drawFacing(box(0, 0), box(0, 200)).middle).toEqual({ x: -34, y: 120 });
  });
});
