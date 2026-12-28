// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { usePageMemory } from '../../src/app/page-memory.js';
import {
  groupLayouts,
  type GroupLayout,
  type PlacedGroup,
} from '../../src/map/boxes/group-layout.js';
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
  MapKind,
  firstMapState,
  pick,
  showCards,
  toggleFolders,
  toggleGroups,
  type MapState,
  type Spot,
} from '../../src/map/map-state.js';
import {
  boxInFocus,
  boxOfSpot,
  boxToShow,
  firstView,
  placeAfter,
  type MapPlace,
} from '../../src/map/view.js';
import { cardLinks } from '../../src/model/card-links.js';
import { fileGroups, type FileGroup } from '../../src/model/file-groups.js';
import { groupLinks } from '../../src/model/group-links.js';
import { PickedKind } from '../../src/model/paths.js';
import { reviewOf } from '../../src/model/review.js';
import { found } from '../helpers/found.js';
import { mapByFolderChange } from '../helpers/map-by-folder-change.js';
import { madeUpChange, type CardsAndLinks } from '../helpers/made-up-change.js';
import { fullStep, modified, packageOf, story, symbolIn } from '../helpers/review-package.js';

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
  const state = toggleGroups(firstMapState(review));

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

  const byStory = firstMapState(review);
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
