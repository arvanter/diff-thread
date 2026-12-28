import { describe, expect, it } from 'vitest';
import type { Size } from '../../src/map/card-text.js';
import { layoutOf, type Box, type MapLayout } from '../../src/map/layout.js';
import {
  boxInFocus,
  boxOfPathButton,
  boxOfSpot,
  bringIntoView,
  firstView,
  isOutOfSight,
  lowestZoom,
  moveIntoView,
  placeAfter,
  wholeMap,
  type MapPlace,
  type RoomOnMap,
} from '../../src/map/view.js';
import type { MapSpot } from '../../src/map/map-state.js';
import { reviewOf } from '../../src/model/review.js';
import { boxAt as boxOfSize } from '../helpers/box-at.js';
import { fullStep, modified, packageOf, story, symbolAt } from '../helpers/review-package.js';

/** The map itself is 48 higher: this ends above its zoom buttons. */
const WINDOW = { width: 1048, height: 648 };
const HERE = { x: 0, y: 0, zoom: 1 };

const at = (name: string) => modified(symbolAt('src/a.ts', name));

const { trees } = reviewOf(
  packageOf({
    stories: [
      story(at('a'), fullStep(at('b'), 1), fullStep(at('c'), 1)),
      story(at('d'), fullStep(at('e'), 1)),
      story(at('f')),
    ],
  }),
);

function mapWith(open: number[], cardHeight = 40, cardWidth = 200): MapLayout {
  return layoutOf(trees, {
    isOpen: (story) => open.includes(story),
    ofCard: () => ({ width: cardWidth, height: cardHeight }),
    ofClosed: () => ({ width: 300, height: 80 }),
  });
}

function boxAt(x: number, y: number, { width = 200, height = 100 }: Partial<Size> = {}): Box {
  return boxOfSize(x, y, [width, height]);
}

function onScreen({ x, y, width, height }: Box, place: MapPlace): number[] {
  return [
    x * place.zoom + place.x,
    y * place.zoom + place.y,
    (x + width) * place.zoom + place.x,
    (y + height) * place.zoom + place.y,
  ].map((value) => Math.round(value));
}

describe('the first view of the map', () => {
  it('is the whole map when that can still be read, never larger than full size', () => {
    expect(firstView({ width: 400, height: 300 }, WINDOW)).toEqual({ x: 24, y: 24, zoom: 1 });
    expect(firstView({ width: 1250, height: 300 }, WINDOW)).toEqual({ x: 24, y: 24, zoom: 0.8 });
    expect(firstView({ width: 400, height: 1000 }, WINDOW)).toEqual({ x: 24, y: 24, zoom: 0.6 });
  });

  it('is the top left at full size when it can’t', () => {
    expect(firstView({ width: 400, height: 1010 }, WINDOW)).toEqual({ x: 24, y: 24, zoom: 1 });
  });
});

describe('the whole map', () => {
  it('fits in the window, however large it is, and zooming out goes that far', () => {
    const large = { width: 4000, height: 12_000 };

    expect(wholeMap(large, WINDOW)).toEqual({ x: 24, y: 24, zoom: 0.05 });
    expect(lowestZoom(large, WINDOW)).toBe(0.05);
    expect(lowestZoom({ width: 400, height: 300 }, WINDOW)).toBe(0.1);
  });

  it('has a zoom also without a map or a window', () => {
    const nothing = { width: 0, height: 0 };

    expect(wholeMap(nothing, WINDOW).zoom).toBe(1);
    expect(wholeMap({ width: 400, height: 300 }, nothing).zoom).toBe(0.1);
    expect(lowestZoom({ width: 400, height: 300 }, nothing)).toBe(0.1);
  });
});

describe('a box that is brought into view', () => {
  const box = { x: 1000, y: 2000, width: 200, height: 100 };

  it('doesn’t move the map when it is in view already', () => {
    const place = { x: -500, y: -1800, zoom: 1 };

    expect(bringIntoView(place, box, WINDOW)).toEqual(place);
  });

  it.each([
    { side: 'left', place: { x: -1100, y: -1800, zoom: 1 }, edges: [24, 200, 224, 300] },
    { side: 'right', place: { x: 0, y: -1800, zoom: 1 }, edges: [824, 200, 1024, 300] },
    { side: 'top', place: { x: -500, y: -2100, zoom: 1 }, edges: [500, 24, 700, 124] },
    { side: 'bottom', place: { x: -500, y: 0, zoom: 2 }, edges: [624, 424, 1024, 624] },
  ])('moves the map as little as it can: $side', ({ place, edges }) => {
    const next = bringIntoView(place, box, WINDOW);

    expect(next.zoom).toBe(place.zoom);
    expect(onScreen(box, next)).toEqual(edges);
  });

  it('is made large enough to read, around its own middle', () => {
    const next = bringIntoView({ x: 100, y: 0, zoom: 0.2 }, box, WINDOW);

    expect(next.zoom).toBe(0.6);
    expect(onScreen(box, next)).toEqual([260, 380, 380, 440]);
  });

  it('starts at the edge when it is larger than the window', () => {
    const wide = { ...box, width: 5000 };

    expect(onScreen(wide, bringIntoView({ x: 0, y: -1800, zoom: 1 }, wide, WINDOW))[0]).toBe(24);
  });

  it('gets free room only when more than a pixel of it is cut off', () => {
    const leftAfter = (x: number): number | undefined =>
      onScreen(boxAt(x, 300), bringIntoView(HERE, boxAt(x, 300), WINDOW))[0];

    expect([-1, -2, 849, 850].map(leftAfter)).toEqual([-1, 24, 849, 824]);
  });

  it('gets free room only when it is cut off after it was made large enough to read', () => {
    const near = boxAt(100, 50);
    const cornersAfter = (x: number): number[] =>
      onScreen(near, bringIntoView({ x, y: 20, zoom: 0.2 }, near, WINDOW));

    expect(cornersAfter(40)).toEqual([20, 10, 140, 70]);
    expect(cornersAfter(0)).toEqual([24, 24, 144, 84]);
  });
});

describe('a box that the map follows', () => {
  const box = { x: 1200, y: 100, width: 200, height: 40 };

  it('comes into view at the zoom the map has, however small that is', () => {
    const moved = moveIntoView({ x: 0, y: 0, zoom: 1 }, box, WINDOW);

    expect(moved).toEqual({ x: -376, y: 0, zoom: 1 });
    expect(onScreen(box, moved)).toEqual([824, 100, 1024, 140]);
    expect(moveIntoView({ x: 0, y: -90, zoom: 0.25 }, box, WINDOW)).toEqual({
      x: 0,
      y: -1,
      zoom: 0.25,
    });
  });

  it('stays where it is when it is in view', () => {
    const place = { x: -300, y: 10, zoom: 0.5 };

    expect(moveIntoView(place, box, WINDOW)).toEqual(place);
  });

  it('comes just into sight, and gets free room when more than 48 of it are cut off', () => {
    const cornerAfter = (x: number, y: number): number[] =>
      onScreen(boxAt(x, y), moveIntoView(HERE, boxAt(x, y), WINDOW)).slice(0, 2);

    expect(cornerAfter(-48, -48)).toEqual([0, 0]);
    expect(cornerAfter(-49, -48)).toEqual([24, 24]);
    expect(cornerAfter(896, 0)).toEqual([848, 0]);
    expect(cornerAfter(897, 0)).toEqual([824, 24]);
  });

  it.each([4, 30, 40])('goes along evenly with an edge that comes nearer by %i', (step) => {
    const windowAfter = (steps: number): Size => ({ ...WINDOW, width: 702 + (2 - steps) * step });
    const followed = boxAt(500, 300);
    let place: MapPlace = HERE;

    const moves = Array.from({ length: 8 }, (_, steps) => {
      const before = place;

      place = moveIntoView(before, followed, windowAfter(steps));

      return before.x - place.x;
    });

    expect(moves).toEqual([0, 0, 0, step - 2, step, step, step, step]);
    expect(bringIntoView(place, followed, windowAfter(7))).toEqual(place);
  });

  it('goes up by the height of the zoom buttons, whatever the sums with a zoom lose', () => {
    const window = { width: 749, height: 541 };
    const zoomedIn = { x: 0, y: 294.5 - 270.5 * 1.2, zoom: 1.2 };
    const card = { width: 216, height: 48 };

    const moveAt = (y: number): string => {
      const beside = moveIntoView(zoomedIn, boxAt(128, y, card), window);
      const under = moveIntoView(beside, boxAt(408, y, card), window);

      return [beside.x - under.x, beside.y - under.y].map(Math.round).join();
    };

    const rows = Array.from({ length: 40 }, (_, row) => 468 + row);

    expect(new Set(rows.map(moveAt))).toEqual(new Set(['0,48']));
  });

  it.each([0.6, 1.2])(
    'stays at that edge when it is brought into view, at a zoom of %d',
    (zoom) => {
      const near = { width: 600.6, height: 648 };
      const place = moveIntoView(
        { x: 600.6 - 700 * zoom + 0.2, y: 0, zoom },
        boxAt(500, 300),
        near,
      );

      expect(onScreen(boxAt(500, 300), place)[2]).toBe(601);
      expect(bringIntoView(place, boxAt(500, 300), near)).toEqual(place);
    },
  );
});

describe('a box that is brought into view or followed', () => {
  it.each([
    { where: 'at the left edge', box: boxAt(0, 300) },
    { where: 'at the right edge', box: boxAt(848, 300) },
    { where: 'at the top', box: boxAt(500, 0) },
    { where: 'right above the zoom buttons', box: boxAt(848, 548) },
    { where: 'right beside the zoom buttons', box: boxAt(548, 596) },
    { where: 'right above the name of the library', box: boxAt(0, 568) },
    { where: 'right beside the name of the library', box: boxAt(72, 596) },
    { where: 'almost as high as the map', box: boxAt(300, 8, { height: 680 }) },
    { where: 'almost as wide as the map', box: boxAt(10, 300, { width: 1034 }) },
  ])('moves nothing when it is all in sight: $where', ({ box }) => {
    expect(bringIntoView(HERE, box, WINDOW)).toEqual(HERE);
    expect(moveIntoView(HERE, box, WINDOW)).toEqual(HERE);
  });

  it.each([
    { from: 'the left side of the zoom buttons', at: [549, 596], brought: 524, followed: 548 },
    { from: 'the right side of the library’s name', at: [71, 596], brought: 524, followed: 568 },
    { from: 'the top of the library’s name', at: [30, 570], brought: 524, followed: 568 },
    { from: 'the lower edge', at: [300, 598], brought: 524, followed: 596 },
  ])('goes up when it is covered or cut off at $from', ({ at, brought, followed }) => {
    const [x = 0, y = 0] = at;
    const box = boxAt(x, y);

    expect(bringIntoView(HERE, box, WINDOW)).toEqual({ ...HERE, y: brought - y });
    expect(moveIntoView(HERE, box, WINDOW)).toEqual({ ...HERE, y: followed - y });
  });

  it.each([
    { how: 'brought', go: bringIntoView },
    { how: 'followed', go: moveIntoView },
  ])('is all in sight afterwards with nothing over it, wherever it was: $how', ({ go }) => {
    const places = [-900, -60, -30, 0, 60, 540, 560, 870, 890, 1500];
    const boxes = [200, 760].flatMap((width) =>
      places.flatMap((x) => places.map((y) => boxAt(x, y, { width }))),
    );

    const isAllInSight = (box: Box): boolean => {
      const [left = 0, top = 0, right = 0, bottom = 0] = onScreen(box, go(HERE, box, WINDOW));

      return [
        left >= 0 && right <= 1048,
        top >= 0 && bottom <= 696,
        right <= 748 || bottom <= 648,
        left >= 72 || bottom <= 668,
      ].every(Boolean);
    };

    expect(boxes).toHaveLength(200);
    expect(boxes.filter((box) => !isAllInSight(box))).toEqual([]);
  });

  it('is moved once when it hardly fits, and not again', () => {
    const box = boxAt(100, 300, { width: 1034 });
    const next = moveIntoView(HERE, box, WINDOW);

    expect(next).toEqual({ x: -76, y: 0, zoom: 1 });
    expect(moveIntoView(next, box, WINDOW)).toEqual(next);
    expect(bringIntoView(next, box, WINDOW)).toEqual(next);
  });

  it.each([
    { map: 'low', height: 371, y: -24 },
    { map: 'high', height: 372, y: 0 },
  ])('keeps free room below it only on a low map: $map', (row) => {
    const window = { width: 1048, height: row.height };

    for (const go of [bringIntoView, moveIntoView]) {
      expect(go(HERE, boxAt(300, 271), window)).toEqual({ ...HERE, y: row.y });
      expect(go(HERE, boxAt(0, 100), window)).toEqual(HERE);
    }
  });

  it.each([
    { map: 'narrow', width: 709, y: -72 },
    { map: 'wide', width: 710, y: 0 },
  ])('keeps free room below it on a narrow map only when it gets the focus: $map', (row) => {
    const window = { width: row.width, height: 648 };
    const card = boxAt(100, 596);

    expect(bringIntoView(HERE, card, window)).toEqual({ ...HERE, y: row.y });
    expect(moveIntoView(HERE, card, window)).toEqual(HERE);
  });
});

describe('a box that is brought into view or followed, with a button for a list on the map', () => {
  const MAP = {
    wide: WINDOW,
    low: { width: 1048, height: 300 },
    narrow: { width: 400, height: 648 },
  };
  const withButton = (window: Size): RoomOnMap => ({ ...window, hasListButton: true });

  it.each([
    { where: 'above the button', map: MAP.wide, box: boxAt(30, 504), brought: 0, followed: 0 },
    { where: 'right beside it', map: MAP.wide, box: boxAt(204, 596), brought: 0, followed: 0 },
    { where: 'a little under it', map: MAP.wide, box: boxAt(203, 520), brought: 40, followed: 16 },
    { where: 'far under it', map: MAP.wide, box: boxAt(30, 560), brought: 80, followed: 80 },
    {
      where: 'under it on a low map',
      map: MAP.low,
      box: boxAt(30, 170),
      brought: 38,
      followed: 14,
    },
    {
      where: 'under it and the zoom buttons',
      map: MAP.narrow,
      box: boxAt(50, 520, { width: 300 }),
      brought: 40,
      followed: 16,
    },
  ])('goes up as far as it has to: $where', ({ map, box, brought, followed }) => {
    const window = withButton(map);

    expect(bringIntoView(HERE, box, window)).toEqual({ ...HERE, y: 0 - brought });
    expect(moveIntoView(HERE, box, window)).toEqual({ ...HERE, y: 0 - followed });
  });

  it('stays without the button', () => {
    for (const [map, box] of [
      [MAP.wide, boxAt(203, 520)],
      [MAP.low, boxAt(30, 170)],
      [MAP.narrow, boxAt(50, 520, { width: 300 })],
    ] as const) {
      expect(bringIntoView(HERE, box, map)).toEqual(HERE);
      expect(moveIntoView(HERE, box, { ...map, hasListButton: false })).toEqual(HERE);
    }
  });

  it('ends above the button when it comes to the lower left from the side', () => {
    const box = boxAt(-300, 540);

    for (const go of [bringIntoView, moveIntoView]) {
      expect(onScreen(box, go(HERE, box, WINDOW))).toEqual([24, 524, 224, 624]);
      expect(onScreen(box, go(HERE, box, withButton(WINDOW)))).toEqual([24, 480, 224, 580]);
    }
  });

  it.each([
    { how: 'brought', go: bringIntoView },
    { how: 'followed', go: moveIntoView },
  ])('has nothing over it afterwards, and isn’t moved again: $how', ({ go }) => {
    const places = [-900, -60, -30, 0, 60, 190, 500, 540, 560, 870, 890, 1500];
    const boxes = [200, 760].flatMap((width) =>
      places.flatMap((x) => places.map((y) => boxAt(x, y, { width }))),
    );

    const isRight = (box: Box): boolean => {
      const place = go(HERE, box, withButton(WINDOW));
      const again = go(place, box, withButton(WINDOW));
      const [left = 0, top = 0, right = 0, bottom = 0] = onScreen(box, place);

      return [
        left >= 0 && right <= 1048,
        top >= 0 && bottom <= 696,
        right <= 748 || bottom <= 648,
        left >= 204 || bottom <= 604,
        again.x === place.x && again.y === place.y,
      ].every(Boolean);
    };

    expect(boxes.filter((box) => !isRight(box))).toEqual([]);
  });
});

describe('a box that is out of sight', () => {
  const box = { x: 100, y: 200, width: 50, height: 20 };

  it.each([
    { side: 'left', out: { x: -300, y: -390 }, partly: { x: -299, y: -390 } },
    { side: 'right', out: { x: 848, y: -390 }, partly: { x: 847, y: -390 } },
    { side: 'top', out: { x: -190, y: -440 }, partly: { x: -190, y: -439 } },
    { side: 'bottom', out: { x: -190, y: 248 }, partly: { x: -190, y: 247 } },
  ])('has no part in the window: $side', ({ out, partly }) => {
    expect(isOutOfSight(box, { ...out, zoom: 2 }, WINDOW)).toBe(true);
    expect(isOutOfSight(box, { ...partly, zoom: 2 }, WINDOW)).toBe(false);
  });
});

describe('a place on the map', () => {
  it('is the box of a card in an open story, and else that of the story’s title', () => {
    expect(boxOfSpot(mapWith([1, 2]), { story: 2, card: '2-1' })).toEqual({
      x: 288,
      y: 260,
      width: 200,
      height: 40,
    });
    expect(boxOfSpot(mapWith([1]), { story: 2, card: '2-1' })).toEqual({
      x: 0,
      y: 202,
      width: 300,
      height: 58,
    });
    expect(boxOfSpot(mapWith([1, 2]), { story: 2 })).toMatchObject({ x: 0, y: 202 });
    expect(boxOfSpot(mapWith([]), { story: 4 })).toBeUndefined();
  });
});

describe('what is shown of a spot that has the focus', () => {
  it('is all of a closed story, and of an open one its title or the card', () => {
    const layout = mapWith([2]);

    expect(boxInFocus(layout, { story: 1 })).toMatchObject({ x: 0, y: 0, height: 80 });
    expect(boxInFocus(layout, { story: 2 })).toMatchObject({ height: 58 });
    expect(boxInFocus(layout, { story: 2, card: '2-1' })).toMatchObject({ width: 200, height: 40 });
  });
});

describe('what is shown of the button for the path of a story', () => {
  const long = modified(symbolAt('src/a.ts', 'renewTheSubscriptionsThatEndBeforeTheNextInvoice'));
  const layoutWith = (isOpen: boolean): MapLayout =>
    layoutOf(
      reviewOf(
        packageOf({
          stories: [story(at('f')), story(long, fullStep(at('b'), 1), fullStep(at('c'), 2))],
        }),
      ).trees,
      {
        isOpen: () => isOpen,
        ofCard: () => ({ width: 200, height: 40 }),
        ofClosed: () => ({ width: 300, height: 80 }),
      },
    );

  it('is the button itself beside the title of an open story, however far that is', () => {
    const [, placed] = layoutWith(true).stories;
    const box = placed && boxOfPathButton(placed);

    expect(box).toMatchObject({ y: (placed?.y ?? 0) + 11, height: 24 });
    expect(box?.x).toBeGreaterThan(440);
    expect(box?.width).toBeLessThan(80);
  });

  it('is all of a closed story', () => {
    const [, placed] = layoutWith(false).stories;

    expect(placed && boxOfPathButton(placed)).toMatchObject({
      y: placed?.y,
      width: 300,
      height: 80,
    });
  });
});

describe('what stays where it is on the screen', () => {
  const nearMiddle = { x: -100, y: 104, zoom: 1 };

  const cornerOf = (layout: MapLayout, spot: MapSpot, place: MapPlace): number[] => {
    const box = boxOfSpot(layout, spot);

    return box === undefined ? [] : onScreen(box, place).slice(0, 2);
  };

  it('is the title of a story that is opened or closed', () => {
    const move = {
      before: mapWith([]),
      after: mapWith([2]),
      place: { x: 30, y: -100, zoom: 0.5 },
      window: WINDOW,
    };
    const next = placeAfter(move, { story: 3 });

    expect(next).toEqual({ x: 354, y: -225, zoom: 0.5 });
    expect(cornerOf(move.after, { story: 3 }, next)).toEqual([354, -100]);
    expect(cornerOf(move.before, { story: 3 }, move.place)).toEqual([354, -100]);
  });

  it('is else the card nearest the middle of the window', () => {
    const move = {
      before: mapWith([1, 2, 3]),
      after: mapWith([1, 2, 3], 120),
      place: nearMiddle,
      window: WINDOW,
    };
    const nearest = { story: 2, card: '2-1' };

    expect(cornerOf(move.before, nearest, nearMiddle)).toEqual([188, 364]);
    expect(cornerOf(move.after, nearest, nearMiddle)).not.toEqual([188, 364]);
    expect(cornerOf(move.after, nearest, placeAfter(move, undefined))).toEqual([188, 364]);
  });

  it.each([
    { side: 'left', place: { x: -30, y: -110 }, size: [470, 524], kept: '1-2', cutOff: '3-0' },
    { side: 'top', place: { x: 136, y: -132 }, size: [1048, 280], kept: '3-0', cutOff: '1-2' },
    { side: 'right', place: { x: 0, y: -72 }, size: [480, 334], kept: '3-0', cutOff: '1-2' },
    { side: 'bottom', place: { x: 400, y: -100 }, size: [1048, 280], kept: '1-2', cutOff: '3-0' },
  ])('is not a card that the window cuts off, even a nearer one: $side', (row) => {
    const [width = 0, height = 0] = row.size;
    const place = { ...row.place, zoom: 1 };
    const move = {
      before: mapWith([1, 3]),
      after: mapWith([1, 3], 120),
      place,
      window: { width, height },
    };
    const kept = { story: Number(row.kept[0]), card: row.kept };
    const cutOff = { story: Number(row.cutOff[0]), card: row.cutOff };
    const next = placeAfter(move, undefined);

    expect(cornerOf(move.after, kept, next)).toEqual(cornerOf(move.before, kept, place));
    expect(cornerOf(move.after, cutOff, next)).not.toEqual(cornerOf(move.before, cutOff, place));
  });

  it('is of two cards as near as each other the one that is read first', () => {
    const place = { x: 136, y: 218, zoom: 1 };
    const move = {
      before: mapWith([1]),
      after: mapWith([1], 120),
      place,
      window: WINDOW,
    };
    const [first, second] = ['1-1', '1-2'].map((card) => ({ story: 1, card }));

    expect(first && cornerOf(move.before, first, place)).toEqual([424, 276]);
    expect(second && cornerOf(move.before, second, place)).toEqual([424, 332]);
    expect(first && cornerOf(move.after, first, placeAfter(move, undefined))).toEqual([424, 276]);
  });

  it('is the title of that card’s story once it is closed, and of a closed story once it is open', () => {
    const closing = {
      before: mapWith([1, 2, 3]),
      after: mapWith([]),
      place: nearMiddle,
      window: WINDOW,
    };
    const opening = { ...closing, before: closing.after, after: closing.before };

    expect(cornerOf(closing.after, { story: 2 }, placeAfter(closing, undefined))).toEqual([
      188, 364,
    ]);
    expect(cornerOf(opening.before, { story: 2 }, nearMiddle)).toEqual([224, 104]);
    expect(cornerOf(opening.after, { story: 2 }, placeAfter(opening, undefined))).toEqual([
      224, 104,
    ]);
  });

  it('is the first closed story in view, where there are no cards, because reading starts there', () => {
    const closed = mapWith([]);
    const move = {
      before: closed,
      after: mapWith([1, 2, 3]),
      place: { x: 24, y: 24, zoom: 1 },
      window: WINDOW,
    };
    const next = placeAfter(move, undefined);

    expect(cornerOf(closed, { story: 2 }, move.place)).toEqual([348, 24]);
    expect(cornerOf(move.after, { story: 1 }, next)).toEqual([24, 24]);
    expect(cornerOf(move.after, { story: 2 }, next)).toEqual([24, 226]);
  });

  it('is what is nearest the middle when nothing is wholly in view', () => {
    const move = {
      before: mapWith([]),
      after: mapWith([1, 2, 3]),
      place: { x: -2200, y: 200, zoom: 5 },
      window: WINDOW,
    };

    expect(cornerOf(move.before, { story: 2 }, move.place)).toEqual([-580, 200]);
    expect(cornerOf(move.after, { story: 2 }, placeAfter(move, undefined))).toEqual([-580, 200]);
  });

  describe('when the cards get larger', () => {
    const before = mapWith([1, 2, 3]);
    const after = mapWith([1, 2, 3], 120, 300);

    const nextOf = (corner: { x: number; y: number }, window: Size): MapPlace =>
      placeAfter({ before, after, place: { ...corner, zoom: 0.5 }, window }, undefined);

    it('is the whole map while that fits in the window', () => {
      expect([after.width, after.height]).toEqual([712, 790]);
      expect(nextOf({ x: 24, y: 30 }, { width: 380, height: 425 })).toEqual({
        x: 24,
        y: 30,
        zoom: 0.5,
      });
      expect(nextOf({ x: 0, y: 0 }, { width: 356, height: 395 })).toEqual({
        x: 0,
        y: 0,
        zoom: 0.5,
      });
    });

    it('is the left edge and the row of the nearest card while only the width fits', () => {
      expect(nextOf({ x: 24, y: 30 }, { width: 380, height: 424 })).toEqual({
        x: 24,
        y: -50,
        zoom: 0.5,
      });
      expect(nextOf({ x: 24, y: -1 }, { width: 380, height: 425 })).toEqual({
        x: 24,
        y: -81,
        zoom: 0.5,
      });
    });

    it('is the nearest card when the width doesn’t fit, or the left edge is out of sight', () => {
      expect(nextOf({ x: 24, y: 30 }, { width: 379, height: 425 })).toEqual({
        x: -26,
        y: -50,
        zoom: 0.5,
      });
      expect(nextOf({ x: -1, y: 30 }, { width: 380, height: 425 })).toEqual({
        x: -51,
        y: -50,
        zoom: 0.5,
      });
    });
  });

  it('is that spot also when the map got too small to be zoomed out that far', () => {
    const move = {
      before: mapWith([1, 2, 3], 20_000),
      after: mapWith([]),
      place: { x: 30, y: -100, zoom: 0.01 },
      window: WINDOW,
    };
    const next = placeAfter(move, { story: 3 });

    expect(next.zoom).toBe(0.1);
    expect(cornerOf(move.after, { story: 3 }, next)).toEqual(
      cornerOf(move.before, { story: 3 }, move.place),
    );
    expect(placeAfter({ ...move, after: move.before }, { story: 3 })).toEqual(move.place);

    const card = { story: 1, card: '1-2' };
    const smaller = { ...move, after: mapWith([1]) };

    expect(cornerOf(smaller.after, card, placeAfter(smaller, card))).toEqual(
      cornerOf(move.before, card, move.place),
    );
  });

  it('is nothing on a map without stories', () => {
    const empty = { stories: [], width: 0, height: 0 };
    const move = { before: empty, after: empty, place: nearMiddle, window: WINDOW };

    expect(placeAfter(move, undefined)).toEqual(nearMiddle);
  });
});
