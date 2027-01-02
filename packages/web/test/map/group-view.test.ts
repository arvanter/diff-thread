// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { usePageMemory } from '../../src/app/page-memory.js';
import {
  groupLayouts,
  type GroupLayout,
  type PlacedGroup,
} from '../../src/map/boxes/group-layout.js';
import { titleStripHeight } from '../../src/map/boxes/box-sizes.js';
import { fileNameWidth } from '../../src/map/boxes/file-shapes.js';
import { openLayouts } from '../../src/map/boxes/open-layouts.js';
import type { PickOnGroups } from '../../src/map/boxes/pick-on-groups.js';
import { CardMode, type Size } from '../../src/map/card-text.js';
import {
  boxFurtherRight,
  keyOf,
  spotOnMap,
  useDrawnMap,
  type ShownMap,
} from '../../src/map/drawn-map.js';
import type { Box } from '../../src/map/layout.js';
import {
  leaveGroups,
  MapKind,
  firstMapState,
  pick,
  showCards,
  toggleFolders,
  type FileSpot,
  type MapState,
  type Spot,
} from '../../src/map/map-state.js';
import {
  boxInFocus,
  boxOfSpot,
  boxToShow,
  bringIntoView,
  firstView,
  isOutOfSight,
  partInSight,
  placeAfter,
  type MapPlace,
} from '../../src/map/view.js';
import { cardLinks } from '../../src/model/card-links.js';
import { fileGroups, type FileGroup, type GroupSpot } from '../../src/model/file-groups.js';
import { groupLinks } from '../../src/model/group-links.js';
import type { CodeRef } from '../../src/model/code-refs.js';
import { PickedKind, type Picked } from '../../src/model/paths.js';
import { reviewOf } from '../../src/model/review.js';
import { found } from '../helpers/found.js';
import { mapByFolderChange } from '../helpers/map-by-folder-change.js';
import { madeUpChange, type CardsAndLinks } from '../helpers/made-up-change.js';
import { fullStep, modified, packageOf, story, symbolIn } from '../helpers/review-package.js';

vi.mock('../../src/map/boxes/starts-open.js', () => ({ startsOpen: () => false }));

const WINDOW = { width: 1048, height: 648 };

function layoutsOf({ codes, links }: CardsAndLinks): (mode: CardMode) => GroupLayout {
  const groups = fileGroups(codes, links);

  return groupLayouts({ groups, links: groupLinks(groups, links) });
}

const { codes, connections } = mapByFolderChange();
const big = layoutsOf({ codes, links: cardLinks(codes, connections) });
const small = layoutsOf(madeUpChange(['a/a', 'b/b'], 'a/a > b/b'));
const [COMPACT, DETAILED] = [big(CardMode.compact), big(CardMode.detailed)];

function fitsIn(map: Size, { x, y, zoom }: MapPlace, window: Size): boolean {
  return x + map.width * zoom <= window.width && y + map.height * zoom <= window.height;
}

describe('the box of a line that the code panel would cover first', () => {
  const [first, second] = DETAILED.groups;
  const line = found(COMPACT.lines.find(({ link }) => link.first !== link.second)).link;

  const rightWith = (
    firstRight: number,
    secondRight: number,
    isTurned = false,
  ): Spot | undefined => {
    const groups = [
      { ...found(first), group: line.first, x: 0, width: firstRight },
      { ...found(second), group: line.second, x: 0, width: secondRight },
    ];
    const layout = { ...COMPACT, groups: isTurned ? groups.reverse() : groups };

    return boxFurtherRight({ kind: MapKind.group, layout }, line);
  };

  it('is the one further to the right, or else the first, in whatever order the boxes are', () => {
    for (const isTurned of [false, true]) {
      expect(rightWith(300, 200, isTurned)).toEqual({ group: line.first });
      expect(rightWith(200, 300, isTurned)).toEqual({ group: line.second });
      expect(rightWith(200, 200, isTurned)).toEqual({ group: line.first });
    }
  });
});

describe('the first view of the map with boxes of files', () => {
  it('is all of a small change, never larger than full size', () => {
    const map = small(CardMode.compact);

    expect(firstView(map, WINDOW)).toEqual({ x: 24, y: 24, zoom: 1 });
    expect(fitsIn(map, firstView(map, WINDOW), WINDOW)).toBe(true);
  });

  it('is all of a large change too, also when that is too small to read', () => {
    const window = { width: 500, height: 400 };
    const place = firstView(DETAILED, window);

    expect(place.zoom).toBeLessThan(0.6);
    expect(fitsIn(DETAILED, place, window)).toBe(true);
  });
});

function groupIn({ groups }: GroupLayout, index: number): PlacedGroup {
  const placed = groups[index];

  if (placed === undefined) {
    throw new Error(`There is no box ${String(index)}.`);
  }

  return placed;
}

function cornerOf(layout: GroupLayout, spot: Spot, { x, y, zoom }: MapPlace): number[] {
  const box = boxOfSpot(layout, spot);

  return [x + (box?.x ?? NaN) * zoom, y + (box?.y ?? NaN) * zoom];
}

function middleOf({ x, y, width, height }: Box): { x: number; y: number } {
  return { x: x + width / 2, y: y + height / 2 };
}

describe('a spot on the map with boxes of files', () => {
  const placed = groupIn(COMPACT, 1);
  const { group, files } = placed;
  const [first, second] = files;

  if (first === undefined || second === undefined) {
    throw new Error('The second box has no two files.');
  }

  it('is a file in its box', () => {
    expect(boxOfSpot(COMPACT, { group, file: second.file })).toEqual({
      x: placed.x + second.x,
      y: placed.y + second.y,
      width: second.width,
      height: second.height,
    });
  });

  it('is the title of its box without a file, or with one of another box', () => {
    const title = { x: placed.x, y: placed.y, width: placed.width, height: first.y };
    const [other] = groupIn(COMPACT, 0).files;

    expect(boxOfSpot(COMPACT, { group })).toEqual(title);
    expect(other && boxOfSpot(COMPACT, { group, file: other.file })).toEqual(title);
  });

  it('is shown as a whole box, or as a file', () => {
    expect(boxToShow(COMPACT, { group })).toBe(placed);
    expect(boxToShow(COMPACT, { group, file: first.file })).toMatchObject({ height: first.height });
    expect(boxToShow(COMPACT, { group, file: second.file })).toEqual(
      boxOfSpot(COMPACT, { group, file: second.file }),
    );
  });

  it('is the title, and not all of the box, when it has the focus', () => {
    expect(boxInFocus(COMPACT, { group })).toEqual(boxOfSpot(COMPACT, { group }));
  });

  it('is the end of a line at that box, with room for its arrow, when the line has the focus', () => {
    for (const { link, points } of COMPACT.lines) {
      const ends = [link.first, link.second].map((end) =>
        found(boxInFocus(COMPACT, { group: end, line: link })),
      );

      expect(ends.map((end) => ({ x: end.x + end.width / 2, y: end.y + end.height / 2 }))).toEqual([
        points[0],
        points.at(-1),
      ]);
      expect(ends.every((end) => end.width >= 20 && end.height >= 20)).toBe(true);
    }
  });

  it('is nowhere without its box', () => {
    const other: FileGroup = { files: [], cards: [] };

    expect(boxOfSpot(COMPACT, { group: other })).toBeUndefined();
    expect(boxOfSpot(COMPACT, { story: 1 })).toBeUndefined();
  });
});

describe('the place of the map from “Compact” to “Detailed”', () => {
  it.each(COMPACT.groups.map((_, index) => index))(
    'leaves the file in the middle of the window where it is: box %i',
    (index) => {
      const window = { width: 500, height: 300 };
      const { group, files } = groupIn(COMPACT, index);
      const file = files[Math.floor(files.length / 2)]?.file ?? failed();
      const spot = { group, file };
      const middle = middleOf(boxOfSpot(COMPACT, spot) ?? failed());
      const place = { x: 250 - middle.x, y: 150 - middle.y, zoom: 1 };
      const after = placeAfter({ place, window, before: COMPACT, after: DETAILED }, undefined);

      expect(cornerOf(DETAILED, spot, after)).toEqual(cornerOf(COMPACT, spot, place));
      expect(cornerOf(DETAILED, spot, place)).not.toEqual(cornerOf(COMPACT, spot, place));
    },
  );
});

describe('what stays where it is on the map with boxes of files, with nothing picked', () => {
  const filesWithLine = ({ groups, lines }: GroupLayout): Required<FileSpot>[] =>
    groups
      .filter(({ group }) =>
        lines.some(({ link }) => link.first === group || link.second === group),
      )
      .flatMap(({ group, files }) => files.map(({ file }) => ({ group, file })));

  const SWITCHES = [
    { to: 'detailed', before: COMPACT, after: DETAILED },
    { to: 'compact', before: DETAILED, after: COMPACT },
  ];

  const WINDOWS = [
    { width: 1390, height: 681 },
    { width: 950, height: 661 },
  ];

  const cases = WINDOWS.flatMap((window) => SWITCHES.map((each) => ({ ...each, window })));

  interface MoveOfBoxes {
    place: MapPlace;
    window: Size;
    before: GroupLayout;
    after: GroupLayout;
  }

  /** How far a spot goes over the screen, across and down. */
  function moveOf(spot: Spot, { place, before, after }: MoveOfBoxes, next: MapPlace): number[] {
    const [was, is] = [cornerOf(before, spot, place), cornerOf(after, spot, next)];

    return [0, 1].map((axis) => Math.round(((is[axis] ?? NaN) - (was[axis] ?? NaN)) * 100) / 100);
  }

  const isAtMargin = (start: number, length: number, room: number): boolean => {
    const margin = length > room ? 24 : Math.min(24, (room - length) / 2);

    return [start, room - start - length].some((side) => Math.abs(side - margin) < 0.01);
  };

  it.each(cases)(
    'is the file nearest to the middle, but for new empty space, from the whole map to $to cards in $window.width pixels',
    ({ before, after, window }) => {
      const place = firstView(before, window);
      const middle = [window.width / 2, window.height / 2];

      const files = filesWithLine(before)
        .map((spot) => {
          const { x, y } = middleOf(found(boxOfSpot(before, spot)));
          const [across = 0, down = 0] = middle;

          return {
            spot,
            far: Math.hypot(place.x + x * place.zoom - across, place.y + y * place.zoom - down),
          };
        })
        .sort((one, other) => one.far - other.far);
      const move = { place, window, before, after };

      const next = placeAfter(move, undefined);
      const [across, down] = moveOf(found(files[0]).spot, move, next);

      expect(across === 0 || isAtMargin(next.x, after.width * next.zoom, window.width)).toBe(true);
      expect(down === 0 || isAtMargin(next.y, after.height * next.zoom, window.height)).toBe(true);
    },
  );

  it.each(cases)(
    'stays, or the map slides up to its margin in a window $window.width wide, wherever it is dragged: $to',
    ({ before, after, window }) => {
      const wrong: string[] = [];
      let slides = 0;

      for (const zoom of [0.6, 0.8, 1]) {
        for (const spot of filesWithLine(before)) {
          const middle = middleOf(found(boxOfSpot(before, spot)));
          const place = {
            x: window.width / 2 - middle.x * zoom,
            y: window.height / 2 - middle.y * zoom,
            zoom,
          };
          const move = { place, window, before, after };
          const next = placeAfter(move, undefined);
          const [across, down] = moveOf(spot, move, next);
          const isRight =
            (across === 0 || isAtMargin(next.x, after.width * zoom, window.width)) &&
            (down === 0 || isAtMargin(next.y, after.height * zoom, window.height));

          slides += across === 0 && down === 0 ? 0 : 1;
          wrong.push(...(isRight ? [] : [`${spot.file.path} at ${String(zoom)}`]));
        }
      }

      expect(wrong).toEqual([]);
      expect(slides).toBeGreaterThan(0);
    },
  );

  const OPEN = { width: 1000, height: 600 };
  const [linked, linkedToo, alone] = COMPACT.groups.map(({ group }) => group);

  /** Boxes of 200 × 70 with one file each, 200 × 40. Only the first two have a line. */
  function boxesAt(corners: readonly (readonly [number, number])[], size: Size): GroupLayout {
    const line = found(COMPACT.lines[0]);

    return {
      ...COMPACT,
      ...size,
      groups: corners.map(([x, y], index) => {
        const placed = groupIn(COMPACT, index);
        const file = { ...found(placed.files[0]), x: 0, y: 30, width: 200, height: 40 };

        return { ...placed, x, y, width: 200, height: 70, files: [file] };
      }),
      lines: [{ ...line, link: { ...line.link, first: found(linked), second: found(linkedToo) } }],
    };
  }

  it.each([
    {
      stays: 'one with a line before a nearer one',
      corners: [
        [600, 300],
        [2000, 2000],
        [400, 260],
      ],
      kept: linked,
    },
    {
      stays: 'one without a line when it is alone',
      corners: [
        [2000, 300],
        [2000, 2000],
        [400, 260],
      ],
      kept: alone,
    },
    {
      stays: 'one all in sight before one cut off',
      corners: [
        [-60, 300],
        [2000, 2000],
        [700, 260],
      ],
      kept: alone,
    },
    {
      stays: 'one partly in sight',
      corners: [
        [-150, 300],
        [400, -80],
        [2000, 2000],
      ],
      kept: linked,
    },
    {
      stays: 'the first of two that are equally near',
      corners: [
        [200, 260],
        [600, 260],
        [2000, 2000],
      ],
      kept: linked,
    },
  ] as const)('is $stays', ({ corners, kept }) => {
    const size = { width: 4000, height: 4000 };
    const place = { x: -1500, y: -1500, zoom: 1 };
    const onMap = corners.map(([x, y]) => [x + 1500, y + 1500] as const);
    const before = boxesAt(onMap, size);
    const after = boxesAt(
      onMap.map(([x, y], index) => [x + 10 * (index + 1), y + 7 * (index + 1)] as const),
      size,
    );
    const move = { place, window: OPEN, before, after };
    const moves = before.groups.map(({ group }) =>
      moveOf({ group }, move, placeAfter(move, undefined)),
    );

    expect(before.groups.filter((_, index) => moves[index]?.every((by) => by === 0))).toEqual(
      before.groups.filter(({ group }) => group === kept),
    );
  });

  it('is the first of two that are equally near, whatever the numbers are rounded to', () => {
    const size = { width: 4000, height: 4000 };
    const before = boxesAt(
      [
        [0, 500],
        [220, 500],
        [3000, 3000],
      ],
      size,
    );
    const after = boxesAt(
      [
        [10, 500],
        [250, 500],
        [3000, 3000],
      ],
      size,
    );

    const kept = Array.from({ length: 200 }, (_, index) => {
      const window = { width: 900 + index, height: 600 };
      const zoom = 0.6 + index / 1000;
      const place = { x: window.width / 2 - 210 * zoom, y: 300 - 550 * zoom, zoom };
      const move = { place, window, before, after };

      return moveOf({ group: found(linked) }, move, placeAfter(move, undefined));
    });

    expect(kept.filter(([across]) => across !== 0)).toEqual([]);
  });

  it('is all in sight when it ends at the edge of the window, whatever that is rounded to', () => {
    const size = { width: 4000, height: 4000 };
    const before = boxesAt(
      [
        [1303, 507],
        [3000, 3000],
        [900, 507],
      ],
      size,
    );
    const after = boxesAt(
      [
        [1313, 507],
        [3000, 3000],
        [930, 507],
      ],
      size,
    );

    const kept = Array.from({ length: 200 }, (_, index) => {
      const zoom = 0.6 + index / 1000;
      const place = { x: OPEN.width - 1503 * zoom, y: 300 - 550 * zoom, zoom };
      const move = { place, window: OPEN, before, after };

      return moveOf({ group: found(linked) }, move, placeAfter(move, undefined));
    });

    expect(kept.filter(([across]) => across !== 0)).toEqual([]);
  });

  it('stays from the second switch on when the map fits with compact cards alone', () => {
    const compact = boxesAt(
      [
        [24, 24],
        [300, 24],
        [600, 24],
      ],
      { width: 900, height: 500 },
    );
    const detailed = boxesAt(
      [
        [24, 24],
        [720, 24],
        [1080, 24],
      ],
      { width: 1300, height: 500 },
    );
    const middle = { group: found(linkedToo) };
    const moves: number[][] = [];
    let place = firstView(compact, OPEN);

    for (const [before, after] of [
      [compact, detailed],
      [detailed, compact],
      [compact, detailed],
    ] as const) {
      const move = { place, window: OPEN, before, after };

      place = placeAfter(move, undefined);
      moves.push(moveOf(middle, move, place));
    }

    expect(moves).toEqual([
      [72, 0],
      [0, 0],
      [0, 0],
    ]);
  });

  it.each([
    { how: 'to the start', was: [24, 2000], is: [324, 2000], slides: -300 },
    { how: 'to the end', was: [-1024, 2000], is: [-1024, 1500], slides: 500 },
    { how: 'only as far as more comes into sight', was: [24, 900], is: [200, 900], slides: -124 },
    {
      how: 'to a smaller margin when little room is left',
      was: [10, 980],
      is: [60, 980],
      slides: -50,
    },
    { how: 'not for 24 pixels', was: [24, 2000], is: [48, 2000], slides: 0 },
    { how: 'for more than 24', was: [24, 2000], is: [49, 2000], slides: -25 },
    { how: 'not beside space that was there before', was: [100, 2000], is: [324, 2000], slides: 0 },
    { how: 'not when it is all in sight', was: [24, 500], is: [400, 500], slides: 0 },
    { how: 'not when it is cut off at both ends', was: [24, 1200], is: [-100, 1200], slides: 0 },
  ])('slides across and down each by itself, $how', ({ was, is, slides }) => {
    const [[start = 0, length = 0], [end = 0, lengthAfter = 0]] = [was, is];
    const inside = 400;
    const window = { width: 1000, height: 1000 };

    const moveAlong = (axis: 'x' | 'y', kept?: Spot): MapPlace => {
      const isAcross = axis === 'x';
      const layoutOf = (at: number, long: number): GroupLayout =>
        boxesAt(
          [isAcross ? [at, 300] : [300, at]],
          isAcross ? { width: long, height: 900 } : { width: 900, height: long },
        );

      return placeAfter(
        {
          place: { x: 50, y: 50, zoom: 1, [axis]: start },
          window,
          before: layoutOf(inside - start, length),
          after: layoutOf(inside - end, lengthAfter),
        },
        kept,
      );
    };

    expect(moveAlong('x')).toEqual({ x: end + slides, y: 50, zoom: 1 });
    expect(moveAlong('y')).toEqual({ x: 50, y: end + slides, zoom: 1 });

    const asked = { group: found(linked) };

    expect(moveAlong('x', asked)).toEqual({ x: end, y: 50, zoom: 1 });
    expect(moveAlong('y', asked)).toEqual({ x: 50, y: end, zoom: 1 });
  });
});

describe('a picked file under the button for lines behind boxes', () => {
  const window = { width: 500, height: 300 };
  const { group, files } = groupIn(COMPACT, 1);
  const spot = { group, file: found(files[0]).file };

  const [compact, detailed] = [COMPACT, DETAILED].map((layout) => ({
    ...layout,
    lines: layout.lines.map((line) => ({ ...line, hasFreeWay: false })),
  }));

  it.each([
    { to: 'detailed', before: found(compact), after: found(detailed) },
    { to: 'compact', before: found(detailed), after: found(compact) },
  ])('stays there with $to cards', ({ before, after }) => {
    const { x, y } = found(boxOfSpot(before, spot));
    const place = { x: 20 - x, y: 270 - y, zoom: 1 };

    expect(cornerOf(before, spot, place)).toEqual([20, 270]);
    expect(cornerOf(after, spot, placeAfter({ place, window, before, after }, spot))).toEqual([
      20, 270,
    ]);
  });
});

describe('the map with a box opened', () => {
  const links = cardLinks(codes, connections);
  const groups = fileGroups(codes, links);
  const ZOOM = 0.8;
  const layoutWith = openLayouts({ groups, links: groupLinks(groups, links) }, links);
  const boxOf = (name: string): FileGroup =>
    found(groups.find(({ namedAfter }) => namedAfter?.node.code.symbol.qualifiedName === name));

  interface Opened {
    group: FileGroup;
    before: GroupLayout;
    after: GroupLayout;
    /** Of the opened box before the switch, with its files and cards. */
    placed: PlacedGroup;
  }

  function opened(name: string, from: CardMode): Opened {
    const group = boxOf(name);
    const to = from === CardMode.compact ? CardMode.detailed : CardMode.compact;
    const [before, after] = [from, to].map((mode) => layoutWith(mode, new Set([group])));

    return {
      group,
      before: found(before),
      after: found(after),
      placed: found(before?.groups.find((box) => box.group === group)),
    };
  }

  const cardsIn = ({ group, files }: PlacedGroup): GroupSpot[] =>
    files.flatMap(({ file }) => file.cards.map((card) => ({ group, file, card })));

  const filesIn = ({ group, files }: PlacedGroup): Pick<GroupSpot, 'group' | 'file'>[] =>
    files.map(({ file }) => ({ group, file }));

  /** With the middle of the spot in the middle of the window. */
  function around(layout: GroupLayout, spot: Spot, window: Size): MapPlace {
    const { x, y } = middleOf(found(boxOfSpot(layout, spot)));

    return { x: window.width / 2 - x * ZOOM, y: window.height / 2 - y * ZOOM, zoom: ZOOM };
  }

  function expectInPlace(before: number[], after: number[]): void {
    expect(after[0]).toBeCloseTo(before[0] ?? NaN, 6);
    expect(after[1]).toBeCloseTo(before[1] ?? NaN, 6);
  }

  describe.each([CardMode.compact, CardMode.detailed])('from %s cards', (from) => {
    const folder = opened('Folder', from);
    const { group, before, after, placed } = folder;

    it('has a card inside its file, below the title of that', () => {
      for (const { file, cards = [], ...at } of placed.files) {
        const title = found(boxOfSpot(before, { group, file }));

        expect(title).toEqual({
          x: placed.x + at.x,
          y: placed.y + at.y,
          width: at.width,
          height: 36,
        });
        expect(cards).toHaveLength(file.cards.length);

        for (const [index, { content, x, y, width, height }] of cards.entries()) {
          expect(content.card).toBe(file.cards[index]);
          expect(boxOfSpot(before, { group, file, card: content.card })).toEqual({
            x: title.x + x,
            y: title.y + y,
            width,
            height,
          });
        }
      }
    });

    it('has the title of the box as high as its strip, also where no file begins right below', () => {
      const lowest = placed.files.map((file) => ({ ...file, y: file.y + 100 }));
      const layout = {
        ...before,
        groups: before.groups.map((box) => (box === placed ? { ...box, files: lowest } : box)),
      };

      expect(boxOfSpot(layout, { group })).toEqual({
        x: placed.x,
        y: placed.y,
        width: placed.width,
        height: titleStripHeight(group),
      });
    });

    it('has all of a file for the light on it, and the start of its title for the focus', () => {
      for (const { file, name, x, y, width, height } of placed.files) {
        const spot = { group, file };

        expect(boxToShow(before, spot)).toEqual({
          x: placed.x + x,
          y: placed.y + y,
          width,
          height,
        });
        expect(boxInFocus(before, spot)).toEqual({
          ...found(boxOfSpot(before, spot)),
          width: fileNameWidth(name),
        });
      }
    });

    it('leaves the map where it is for the focus on a title with its name in sight, however wide', () => {
      const { width, height } = found(boxOfSpot(before, { group }));
      const window = { width: 900, height: 600 };
      const seen = [{ group }, ...filesIn(placed)].map((spot) => {
        const { x, y } = found(boxOfSpot(before, spot));
        const place = { x: 300 - x, y: 200 - y, zoom: 1 };

        return [place, bringIntoView(place, found(boxInFocus(before, spot)), window)] as const;
      });

      expect(width).toBeGreaterThan(window.width);
      expect(height).toBeLessThan(window.height);
      expect(seen.filter(([place, next]) => place.x !== next.x || place.y !== next.y)).toEqual([]);
    });

    it('shows a card alone, whether the reviewer goes to it or it has the focus', () => {
      for (const spot of cardsIn(placed)) {
        expect(boxToShow(before, spot)).toEqual(boxOfSpot(before, spot));
        expect(boxInFocus(before, spot)).toEqual(boxOfSpot(before, spot));
      }
    });

    it('has a check box at the right end of a card and of the title of a file, seen by itself', () => {
      for (const [spots, inset] of [
        [cardsIn(placed), 2],
        [filesIn(placed), 8],
      ] as const) {
        for (const spot of spots) {
          const { x, y, width, height } = found(boxOfSpot(before, spot));
          const box = {
            x: x + width - inset - 24,
            y: y + (height - 24) / 2,
            width: 24,
            height: 24,
          };
          const checkBox = { ...spot, isCheckBox: true } as const;

          expect(boxOfSpot(before, checkBox)).toEqual(box);
          expect(boxInFocus(before, checkBox)).toEqual(box);
        }
      }
    });

    it('has the file in place of a check box when its box is closed', () => {
      const closed = layoutWith(from, new Set());

      for (const spot of [...filesIn(placed), ...cardsIn(placed)]) {
        expect(boxOfSpot(closed, { ...spot, isCheckBox: true })).toEqual(
          boxOfSpot(closed, { group, file: spot.file }),
        );
      }
    });

    it('keeps a card, the title of a file and that of the box where they are, there and back', () => {
      const window = { width: 1000, height: 600 };

      for (const spot of [{ group }, ...filesIn(placed), ...cardsIn(placed)]) {
        const place = around(before, spot, window);
        const there = placeAfter({ place, window, before, after }, spot);
        const back = placeAfter({ place: there, window, before: after, after: before }, spot);

        expectInPlace(cornerOf(before, spot, place), cornerOf(after, spot, there));
        expectInPlace(cornerOf(before, spot, place), cornerOf(before, spot, back));
      }
    });

    it.each([
      { name: 'Folder', least: 68 },
      { name: 'MapLayout', least: 6 },
    ])('keeps the card nearest to the middle when nothing is picked: $name', ({ name, least }) => {
      const box = opened(name, from);
      const window = { width: 560, height: 300 };
      const spots = cardsIn(box.placed);
      const end = { width: window.width - 24, height: window.height - 24 };
      let kept = 0;
      let others = 0;

      for (const spot of spots) {
        const place = around(box.before, spot, window);
        const next = placeAfter({ place, window, ...box }, undefined);
        const [was, is] = [cornerOf(box.before, spot, place), cornerOf(box.after, spot, next)];
        const isKept = was.every((at, axis) => Math.abs(at - (is[axis] ?? NaN)) < 0.01);
        const isAtItsEnd =
          Math.abs(next.x + box.after.width * ZOOM - end.width) < 0.01 ||
          Math.abs(next.y + box.after.height * ZOOM - end.height) < 0.01;

        const isOtherInSight = box.before.groups.some(
          (other) => other.group !== box.group && !isOutOfSight(other, place, window),
        );

        kept += isKept ? 1 : 0;
        others += isOtherInSight ? 1 : 0;
        expect(isKept || isAtItsEnd).toBe(true);
      }

      expect(others).toBeGreaterThan(0);
      expect(kept).toBeGreaterThanOrEqual(least);
    });

    it('keeps the card of a picked box or file nearest to the middle when no title is in sight', () => {
      const tall = cardsIn(placed).filter(
        ({ file, card }) => file.cards.length > 3 && file.cards.at(-1) === card,
      );

      expect(tall.length).toBeGreaterThan(0);

      for (const spot of tall) {
        const window = { width: 300, height: 40 };
        const place = around(before, spot, window);
        const move = { place, window, before, after };

        expect(partInSight(spot, move)).toBe(spot);
        expect(partInSight({ group, file: spot.file }, move)).toEqual(spot);
        expect(partInSight({ group }, move)).toEqual(spot);
      }
    });

    it('has a title that ends at the edge of the window out of sight, whatever that is rounded to', () => {
      const [spot] = filesIn(placed);
      const title = found(boxOfSpot(before, found(spot)));
      const window = { width: 1000, height: 600 };
      const seen = Array.from({ length: 200 }, (_, index) => {
        const zoom = 0.6 + index / 1000;
        const place = { x: 50 - title.x * zoom, y: -(title.y + title.height) * zoom, zoom };

        return found(partInSight(found(spot), { place, window, before, after }));
      });

      expect(seen.filter((part) => !('card' in part))).toEqual([]);
    });

    it('keeps nothing of a picked file when only cards of another one are in sight', () => {
      const [first, other] = filesIn(placed);
      const spot = found(cardsIn(placed).find(({ file }) => file === found(first).file));
      const window = { width: 20, height: 20 };
      const move = { place: around(before, spot, window), window, before, after };

      expect(partInSight(found(other), move)).toBeUndefined();
      expect(partInSight(found(cardsIn(placed).at(-1)), move)).toBeUndefined();
    });

    it('finds the card of a closed box at its file, as on a map with all boxes closed', () => {
      const closed = found(before.groups.find((box) => box.group !== group));
      const [spot] = cardsIn(closed);
      const { file } = found(spot);

      for (const boxAt of [boxOfSpot, boxToShow, boxInFocus]) {
        expect(boxAt(before, found(spot))).toEqual(boxAt(before, { group: closed.group, file }));
      }
    });

    it('goes from a card to its file when its box is closed', () => {
      const window = { width: 1000, height: 600 };
      const closed = layoutWith(from);

      for (const spot of cardsIn(placed)) {
        const place = around(before, spot, window);
        const next = placeAfter({ place, window, before, after: closed }, spot);

        expectInPlace(cornerOf(before, spot, place), cornerOf(closed, spot, next));
        expect(boxOfSpot(closed, spot)).toEqual(boxOfSpot(closed, { group, file: spot.file }));
      }
    });
  });
});

function failed(): never {
  throw new Error('It is not on the map.');
}

describe('the map with boxes of files that is drawn', () => {
  const review = reviewOf(
    packageOf({
      stories: [
        story(modified(symbolIn('src/a')), fullStep(modified(symbolIn('src/b')), 1)),
        story(modified(symbolIn('src/c'))),
      ],
    }),
  );
  const state = firstMapState(review);

  it('is the kept one, compact or detailed, for as long as the page is open', () => {
    const { result, rerender } = renderHook(() => {
      const { groupLayoutOf } = usePageMemory(review);

      return {
        compact: useDrawnMap(review, state, groupLayoutOf).map,
        detailed: useDrawnMap(review, showCards(state, CardMode.detailed), groupLayoutOf).map,
      };
    });
    const { compact, detailed } = result.current;

    rerender();

    expect(compact.kind).toBe(MapKind.group);
    expect(compact.layout).toEqual(groupLayouts(review.groupedFiles)(CardMode.compact));
    expect(detailed.layout).toEqual(groupLayouts(review.groupedFiles)(CardMode.detailed));
    expect(result.current.compact.layout).toBe(compact.layout);
    expect(result.current.detailed.layout).toBe(detailed.layout);
  });

  it('is not worked out again after a look at the other kind of cards', () => {
    const { result, rerender } = renderHook(
      ({ mode }) =>
        useDrawnMap(review, showCards(state, mode), usePageMemory(review).groupLayoutOf),
      { initialProps: { mode: CardMode.compact as CardMode } },
    );
    const first = result.current.map.layout;

    rerender({ mode: CardMode.detailed });

    expect(result.current.map.layout).not.toBe(first);

    rerender({ mode: CardMode.compact });

    expect(result.current.map.layout).toBe(first);
  });

  function mapFor(shown: MapState): ShownMap {
    const groupLayoutOf = groupLayouts(review.groupedFiles);

    return renderHook(() => useDrawnMap(review, shown, groupLayoutOf)).result.current.map;
  }

  const byStory = leaveGroups(firstMapState(review));
  const maps = [byStory, toggleFolders(byStory, review), state].map(mapFor);
  const [level] = review.folderLevels;

  it('has a key of its own to remember its place by', () => {
    expect(maps.map(keyOf)).toEqual([undefined, level, MapKind.group]);
  });

  it('has the card of the open code in its file, and the other maps have it where it was', () => {
    const card = { story: 2, card: '2-0' };
    const { groupedFiles } = review;

    expect(maps.map((map) => spotOnMap(review, map, card))).toEqual([
      card,
      level?.spotOf('2-0'),
      groupedFiles.spotOf('2-0'),
    ]);
    expect(groupedFiles.spotOf('2-0')?.file.path).toBe('src/c.ts');
    expect(level?.spotOf('2-0')?.card).toBe('2-0');
    expect(maps.map((map) => spotOnMap(review, map, undefined))).toEqual([
      undefined,
      undefined,
      undefined,
    ]);
  });

  it('has a pick at a card for code, at the file for a file, and at both cards of a link', () => {
    const { groupedFiles, trees } = review;
    const [first, second] = [found(groupedFiles.spotOf('1-0')), found(groupedFiles.spotOf('2-0'))];
    const pickOf = (picked: Picked): PickOnGroups => found(mapFor(pick(state, picked)).pick);
    const codeOf = (id: string): CodeRef =>
      found(trees.flatMap(({ nodes }) => nodes).find((node) => node.id === id)).code;

    const ofCode = pickOf({ kind: PickedKind.code, code: codeOf('1-0') });
    const ofFile = pickOf({ kind: PickedKind.file, file: first.file });
    const ofLink = pickOf({ kind: PickedKind.link, from: codeOf('1-0'), to: codeOf('2-0') });

    expect(ofCode.spot).toBe(first);
    expect(Object.keys(found(ofFile.spot))).toEqual(['group', 'file']);
    expect(ofFile.spot?.group).toBe(first.group);
    expect(ofFile.spot?.file).toBe(first.file);
    expect(ofLink.places).toHaveLength(2);
    expect(ofLink.places[0]).toBe(first);
    expect(ofLink.places[1]).toBe(second);
  });

  it('has no path, also while something is followed', () => {
    const [code] = review.trees.flatMap(({ nodes }) => nodes.map((node) => node.code));
    const followed = pick(state, { kind: PickedKind.code, code: code ?? failed() });
    const { result } = renderHook(() =>
      useDrawnMap(review, followed, groupLayouts(review.groupedFiles)),
    );

    expect(result.current.map.path).toBeUndefined();
    expect(result.current.shownPath).toBeUndefined();
  });
});
