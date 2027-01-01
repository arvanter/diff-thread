import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { linkWeight, zoomInRoom } from '../../../src/map/boxes/arrangement-cost.js';
import { boxSizes } from '../../../src/map/boxes/box-sizes.js';
import { fileNames } from '../../../src/map/boxes/file-names.js';
import {
  groupLayouts,
  type GroupLayout,
  type GroupedBoxes,
  type PlacedGroup,
} from '../../../src/map/boxes/group-layout.js';
import type { Point } from '../../../src/map/boxes/lane-grid.js';
import { LineWidth, shapeOf } from '../../../src/map/boxes/line-shape.js';
import { placeLinkedBoxes } from '../../../src/map/boxes/linked-boxes.js';
import { CardMode } from '../../../src/map/card-text.js';
import { cardLinks } from '../../../src/model/card-links.js';
import { fileGroups } from '../../../src/model/file-groups.js';
import { groupLinks } from '../../../src/model/group-links.js';
import { reviewOf } from '../../../src/model/review.js';
import {
  crossingPairs,
  linesBehindBoxes,
  linesOnTop,
  overlappingBoxes,
  type LineOfPlaces,
} from '../../helpers/drawn-lines.js';
import { madeUpChange, type CardsAndLinks } from '../../helpers/made-up-change.js';
import { mapByFolderChange } from '../../helpers/map-by-folder-change.js';
import { usedByMany } from '../../helpers/used-by-many.js';

const BOTH = [CardMode.compact, CardMode.detailed] as const;

function grouped({ codes, links }: CardsAndLinks): GroupedBoxes {
  const groups = fileGroups(codes, links);

  return { groups, links: groupLinks(groups, links) };
}

type InOrder = <Thing>(all: readonly Thing[]) => Thing[];

const turnedAround: InOrder = (all) => [...all].reverse();

/** Every seventh first, then the ones after these, and so on. */
const mixed: InOrder = (all) =>
  [0, 1, 2, 3, 4, 5, 6].flatMap((start) => all.filter((_, i) => i % 7 === start));

/** That change, with its cards and links in this order. */
function bigChange(inOrder: InOrder = (all) => [...all]): GroupedBoxes {
  const { codes, connections } = mapByFolderChange();
  const [cards, uses] = [inOrder(codes), inOrder(connections)];

  return grouped({ codes: cards, links: cardLinks(cards, uses) });
}

/** So many files that use `a`, so many that use `b`, which `a` uses, and so many on their own. */
function twoGroups(inFirst: number, inSecond: number, alone = 0): GroupedBoxes {
  const files = Object.entries({ a: inFirst, b: inSecond }).map(([name, count]) =>
    Array.from({ length: count }, (_, i) => `${name}${String(i)}/${name}${String(i)}`),
  );
  const others = Array.from({ length: alone }, (_, i) => `z${String(i)}/z${String(i)}`);
  const inside = files.flatMap(([first = '', ...rest]) => rest.map((file) => `${file} > ${first}`));

  return grouped(madeUpChange([...files.flat(), ...others], ...inside, 'a0/a0 > b0/b0'));
}

/** Each of these files is a group: `a` has the code `a/a`. */
function groupsOf(files: readonly string[], ...links: string[]): GroupedBoxes {
  const change = madeUpChange(
    files.map((file) => `${file}/${file}`),
    ...links,
  );
  const groups = change.codes.map((code) => {
    const [alone] = fileGroups([code], []);

    return { files: alone?.files ?? [], cards: [code], namedAfter: code };
  });

  return { groups, links: groupLinks(groups, change.links) };
}

const big = bigChange();

const bigLayouts = groupLayouts(big);

const pathsIn = ({ group }: PlacedGroup): string[] => group.files.map(({ path }) => path);

function linesOf({ groups, lines }: GroupLayout): LineOfPlaces[] {
  const numbers = new Map(groups.map(({ group }, i) => [group, i]));

  return lines.map(({ link, points }) => ({
    ends: [numbers.get(link.first) ?? -1, numbers.get(link.second) ?? -1],
    points,
  }));
}

/** The first file of each box, by columns: the middles of the boxes in one are below each other. */
function columnsOf(
  { groups }: Pick<GroupLayout, 'groups'> = { groups: [] },
): (string | undefined)[][] {
  const middleOf = ({ x, width }: PlacedGroup): number => x + width / 2;
  const middles = [...new Set(groups.map(middleOf))].sort((one, other) => one - other);

  return middles.map((middle) =>
    groups
      .filter((placed) => middleOf(placed) === middle)
      .sort((one, other) => one.y - other.y)
      .map((placed) => pathsIn(placed)[0]),
  );
}

/** Without the cards and the links themselves. */
function placesIn(layout: GroupLayout | undefined): unknown {
  return (
    layout && {
      boxes: layout.groups.map((placed) => ({
        at: [placed.x, placed.y, placed.width, placed.height],
        files: placed.files.map(({ name, x, y, width, height }) => [name, x, y, width, height]),
      })),
      lines: layout.lines.map(({ points, hasFreeWay }) => ({ points, hasFreeWay })),
      size: [layout.width, layout.height],
    }
  );
}

describe.each(BOTH)('the map of the big change, %s', (mode) => {
  const { groups, links } = big;
  const layout = bigLayouts(mode);

  it('has a box for each group, on top of no other', () => {
    expect(layout.groups.map(({ group }) => group)).toEqual(groups);
    expect(overlappingBoxes(layout.groups)).toEqual([]);
  });

  it('has every file of a group inside its box, on top of no other, by its short name', () => {
    const nameOf = fileNames(groups.flatMap(({ files }) => files.map(({ path }) => path)));

    for (const { group, files, width, height } of layout.groups) {
      const right = Math.max(...files.map((file) => file.x + file.width));
      const bottom = Math.max(...files.map((file) => file.y + file.height));

      expect(files.map(({ file }) => file)).toEqual(group.files);
      expect(files.map(({ name }) => name)).toEqual(group.files.map(({ path }) => nameOf(path)));
      expect(overlappingBoxes(files)).toEqual([]);
      expect(Math.min(...files.flatMap(({ x, y }) => [x, y]))).toBeGreaterThan(0);
      expect([right < width, bottom < height]).toEqual([true, true]);
      expect(height - bottom).toBeLessThan(36);
    }
  });

  it('has a line for each two linked groups, behind no box and on top of no other line', () => {
    const lines = linesOf(layout);

    expect(layout.lines.map(({ link }) => link)).toEqual(links);
    expect(layout.lines.every(({ hasFreeWay }) => hasFreeWay)).toBe(true);
    expect(linesBehindBoxes(lines, layout.groups)).toEqual([]);
    expect(linesOnTop(lines)).toEqual([]);
  });

  it('begins at 0, and ends with its last box or line', () => {
    const places = [
      ...layout.groups.flatMap(({ x, y, width, height }) => [
        { x, y },
        { x: x + width, y: y + height },
      ]),
      ...layout.lines.flatMap(({ points }) => points),
    ];
    const [xs, ys] = [places.map(({ x }) => x), places.map(({ y }) => y)];

    expect([Math.min(...xs), Math.min(...ys)]).toEqual([0, 0]);
    expect([layout.width, layout.height]).toEqual([Math.max(...xs), Math.max(...ys)]);
  });
});

describe.each([
  { mode: CardMode.compact, mostCrossing: 16, leastZoom: 0.69 },
  { mode: CardMode.detailed, mostCrossing: 15, leastZoom: 0.58 },
])('the places of the big change, $mode', ({ mode, mostCrossing, leastZoom }) => {
  type Places = [x: number, y: number][];

  const layout = bigLayouts(mode);
  const lines = linesOf(layout);
  const recorded = (
    JSON.parse(
      readFileSync(path.join(import.meta.dirname, '../../helpers/big-change-places.json'), 'utf8'),
    ) as Record<CardMode, { boxes: number[][]; lines: [number, number, ...Places][] }>
  )[mode];

  it('are the ones that were kept', () => {
    expect(layout.groups.map(({ x, y, width, height }) => [x, y, width, height])).toEqual(
      recorded.boxes,
    );
    expect(lines.map(({ ends, points }) => [...ends, ...points.map(({ x, y }) => [x, y])])).toEqual(
      recorded.lines,
    );
  });

  it('let the map fit large, with few of its 29 lines that cross', () => {
    expect(lines).toHaveLength(29);
    expect(crossingPairs(lines).length).toBeLessThanOrEqual(mostCrossing);
    expect(zoomInRoom(layout)).toBeGreaterThanOrEqual(leastZoom);
  });

  it('have the users on the left, by the weight of the lines that go one way', () => {
    const middleOf = (box: number): number => {
      const { x = 0, width = 0 } = layout.groups[box] ?? {};

      return x + width / 2;
    };

    const toTheRight = big.links.map(({ toSecond, toFirst }, i) => {
      const [first = 0, second = 0] = lines[i]?.ends ?? [];
      const isBothWays = toSecond.length > 0 && toFirst.length > 0;
      const way = toSecond.length > 0 ? 1 : -1;
      const side = Math.sign(middleOf(second) - middleOf(first)) * way;

      return isBothWays ? 0 : side * linkWeight(toSecond.length + toFirst.length);
    });

    expect(toTheRight.reduce((sum, weight) => sum + weight, 0)).toBeGreaterThan(0);
  });

  it('leave every corner of a line its full radius, but for the two of one short step', () => {
    const corners = lines.flatMap(({ points }) => {
      const { line } = shapeOf({
        points,
        width: LineWidth.link,
        isStartUsed: true,
        isEndUsed: true,
      });

      return [...line.matchAll(/L([\d. -]+)Q([\d. -]+)/g)].map(([, start = '', curve = '']) => {
        const [x = 0, y = 0] = start.split(' ').map(Number);
        const [cornerX = 0, cornerY = 0, endX = 0, endY = 0] = curve.split(' ').map(Number);
        const into = Math.abs(x - cornerX) + Math.abs(y - cornerY);
        const outOf = Math.abs(endX - cornerX) + Math.abs(endY - cornerY);

        return [into, outOf];
      });
    });

    expect(corners).toHaveLength(lines.reduce((sum, { points }) => sum + points.length - 2, 0));

    const tight = corners.filter(([into, outOf]) => into !== 9 || outOf !== 9);

    expect(tight).toEqual([
      [6, 6],
      [6, 6],
    ]);
  });
});

describe('a box whose files have squares', () => {
  const cards = (file: string, count: number): string[] =>
    Array.from({ length: count }, (_, i) => `${file}/${file}${String(i)}`);

  /** What is empty below the last file, besides the room that is always there. */
  const emptyBelow = ({ height, files }: PlacedGroup): number =>
    height - Math.max(...files.map((file) => file.y + file.height)) - 12;

  it.each(
    BOTH.flatMap((mode) => [
      { mode, what: 'whose title is wider than its files', file: 'a', count: 40 },
      {
        mode,
        what: 'whose last square fits only on the grid of the map',
        file: 'folder-box-1',
        count: 11,
      },
    ]),
  )('has no strip left empty below them: $mode, $what', ({ mode, file, count }) => {
    const { groups } = groupLayouts(
      grouped(madeUpChange([...cards(file, count), 'b/b'], `b/b > ${file}/${file}0`)),
    )(mode);
    const [box] = groups;

    expect(groups).toHaveLength(1);
    expect(box?.files.map((placed) => placed.file.cards.length)).toEqual([count, 1]);
    expect(box && emptyBelow(box)).toBeLessThan(24);
    expect(box && emptyBelow(box)).toBeGreaterThanOrEqual(0);
  });
});

describe('the search for the places of the big change', () => {
  it('is the same with half of both limits', () => {
    const nameOf = fileNames(
      big.groups.flatMap(({ files }) => files.map(({ path: file }) => file)),
    );
    const sizes = big.groups.map((group) => boxSizes(group, nameOf, CardMode.compact));
    const links = big.links.map(({ first, second, toSecond, toFirst }) => ({
      first: big.groups.indexOf(first),
      second: big.groups.indexOf(second),
      toSecond: toSecond.length,
      toFirst: toFirst.length,
    }));

    expect(placeLinkedBoxes(sizes, links, { mostTried: 750_000, mostLooked: 1_000_000 })).toEqual(
      placeLinkedBoxes(sizes, links),
    );
  });
});

describe('a line of the map', () => {
  /** On which edge of the box a place is, but not at a corner. */
  function edgeAt({ x, y, width, height }: PlacedGroup, at: Point): string | undefined {
    const [right, down] = [at.x - x, at.y - y];
    const isBeside = down > 0 && down < height;
    const isAbove = right > 0 && right < width;
    const edges = [
      { name: 'left', isAt: isBeside && right === 0 },
      { name: 'right', isAt: isBeside && right === width },
      { name: 'top', isAt: isAbove && down === 0 },
      { name: 'bottom', isAt: isAbove && down === height },
    ];

    return edges.find(({ isAt }) => isAt)?.name;
  }

  it('leads from the first box of its link to the second', () => {
    const change = groupsOf(['a', 'b', 'c'], 'c/c > a/a', 'b/b > a/a');
    const { groups, lines } = groupLayouts(change)(CardMode.compact);

    expect(lines).toHaveLength(2);

    for (const { link, points } of lines) {
      const [first, second] = [link.first, link.second].map((group) =>
        groups.filter((placed) => placed.group === group),
      );

      expect(first?.map((box) => edgeAt(box, points[0] ?? box))).toEqual([expect.any(String)]);
      expect(second?.map((box) => edgeAt(box, points.at(-1) ?? box))).toEqual([expect.any(String)]);
    }
  });
});

describe('a map, compact and detailed', () => {
  const [compact, detailed] = BOTH.map(bigLayouts);
  const detailedFirst = groupLayouts(big);
  const [detailedAtFirst, compactAfter] = [CardMode.detailed, CardMode.compact].map(detailedFirst);
  const turned = BOTH.map(groupLayouts(bigChange(turnedAround)));
  const inAMix = BOTH.map(groupLayouts(bigChange(mixed)));

  it('has the same boxes in each column', () => {
    expect(columnsOf(detailed)).toEqual(columnsOf(compact));
    expect(columnsOf(compact)).toHaveLength(4);
    expect(detailed?.groups.map(({ height }) => height)).not.toEqual(
      compact?.groups.map(({ height }) => height),
    );
  });

  it('has the same boxes in each column where the detailed one alone would have others', () => {
    const [compactOne, detailedOne] = BOTH.map(groupLayouts(twoGroups(12, 8)));

    expect(columnsOf(compactOne)).toEqual([['src/a0.ts'], ['src/b0.ts']]);
    expect(columnsOf(detailedOne)).toEqual(columnsOf(compactOne));
  });

  it('has the box that uses the other one on the left, also when it stands second', () => {
    const { groups } = groupLayouts(twoGroups(8, 12))(CardMode.compact);

    expect(groups.map((placed) => pathsIn(placed)[0])).toEqual(['src/b0.ts', 'src/a0.ts']);
    expect(columnsOf({ groups })).toEqual([['src/a0.ts'], ['src/b0.ts']]);
  });

  it('is the same whichever of the two is asked for first', () => {
    expect([compactAfter, detailedAtFirst]).toEqual([compact, detailed]);
  });

  it('is worked out once', () => {
    const layouts = groupLayouts(groupsOf(['a', 'b'], 'a/a > b/b'));
    const [compact, detailed] = BOTH.map(layouts);

    expect(layouts(CardMode.compact)).toBe(compact);
    expect(layouts(CardMode.detailed)).toBe(detailed);
  });

  it('is the same with the cards and the links in another order', () => {
    expect(turned.map(placesIn)).toEqual([compact, detailed].map(placesIn));
  });

  it('is the same with the cards and the links mixed', () => {
    expect(inAMix.map(placesIn)).toEqual([compact, detailed].map(placesIn));
  });

  it('is the same with the links between the groups in another order', () => {
    const { groups, links } = groupsOf(
      ['a', 'b', 'c', 'd', 'e', 'f'],
      ...['b/b > a/a', 'c/c > a/a', 'd/d > b/b', 'd/d > a/a'],
    );
    const [one, other] = [links, [...links].reverse()].map((inOrder) =>
      groupLayouts({ groups, links: inOrder })(CardMode.compact),
    );

    expect(other?.groups).toEqual(one?.groups);
    expect([...(other?.lines ?? [])].reverse()).toEqual(one?.lines);
  });

  it('is not worked out for a link whose first group is missing, or stands after the second', () => {
    const { groups, links } = groupsOf(['a', 'b'], 'a/a > b/b');

    expect(() => groupLayouts({ groups: [...groups].reverse(), links })(CardMode.compact)).toThrow(
      'A link is not between a group of the map and a later one',
    );
    expect(() => groupLayouts({ groups: groups.slice(1), links })(CardMode.compact)).toThrow(
      'A link is not between a group of the map and a later one',
    );
  });
});

describe.each(BOTH)('a map with boxes without a line, %s', (mode) => {
  it('has them in their order, clear of the others', () => {
    const { groups, lines } = groupLayouts(groupsOf(['c', 'a', 'd', 'b'], 'a/a > b/b'))(mode);
    const [width = 0, height = 0] = groups.flatMap((box) => [box.width, box.height]);

    expect(groups.map(pathsIn)).toEqual([['src/c.ts'], ['src/a.ts'], ['src/d.ts'], ['src/b.ts']]);
    expect(lines).toHaveLength(1);
    expect(groups.map(({ x, y }) => [x, y])).toEqual([
      [width + 132, 0],
      [0, 0],
      [width + 132, height + 48],
      [0, height + 96],
    ]);
  });

  it('has the files on their own last, in as many columns as let the map fit larger', () => {
    const { groups, lines } = groupLayouts(twoGroups(4, 4, 80))(mode);
    const last = groups.at(-1);

    expect(groups).toHaveLength(3);
    expect(lines).toHaveLength(1);
    expect(last?.group.namedAfter).toBeUndefined();
    expect(last?.files).toHaveLength(80);
    expect(new Set(last?.files.map(({ x }) => x)).size).toBeGreaterThan(3);
    expect(new Set(last?.files.map(({ y }) => y)).size).toBeGreaterThan(3);
    expect(overlappingBoxes(groups)).toEqual([]);
  });

  it('has the files on their own after another box without a line', () => {
    const alone = Array.from({ length: 30 }, (_, i) => `z${String(i)}/z${String(i)}`);
    const change = grouped(madeUpChange(['a/a', 'b/b', ...alone], 'a/a > b/b'));
    const { groups } = groupLayouts(change)(mode);
    const [pair, last] = groups;

    expect(groups.map(({ files }) => files.length)).toEqual([2, 30]);
    expect(last?.group.namedAfter).toBeUndefined();
    expect(pair && [pair.x, pair.y]).toEqual([0, 0]);
    expect(overlappingBoxes(groups)).toEqual([]);

    for (const { files, width, height } of groups) {
      expect(Math.max(...files.map((file) => file.x + file.width))).toBeLessThan(width);
      expect(Math.max(...files.map((file) => file.y + file.height))).toBeLessThan(height);
    }
  });

  it('is only these when no box has a line', () => {
    const { groups, lines, ...size } = groupLayouts(groupsOf(['a', 'b']))(mode);
    const [width = 0, height = 0] = groups.flatMap((box) => [box.width, box.height]);

    expect(lines).toEqual([]);
    expect(groups.map(({ x, y }) => [x, y])).toEqual([
      [0, 0],
      [0, height + 48],
    ]);
    expect(size).toEqual({ width, height: 2 * height + 48 });
  });

  it('has one box at 0 for a change with one group', () => {
    const { groups, lines, ...size } = groupLayouts(groupsOf(['a']))(mode);

    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ x: 0, y: 0, ...size });
    expect(lines).toEqual([]);
  });

  it('is empty for a change without a group', () => {
    expect(groupLayouts({ groups: [], links: [] })(mode)).toEqual({
      groups: [],
      lines: [],
      width: 0,
      height: 0,
    });
  });
});

describe.each(BOTH)('the map of 60 groups, %s', (mode) => {
  const files = Array.from({ length: 60 }, (_, i) => `g${String(i)}`);
  const links = files.slice(1, 40).map((file, i) => {
    const used = files[Math.floor(i / 3)] ?? '';

    return `${file}/${file} > ${used}/${used}`;
  });
  const layout = groupLayouts(groupsOf(files, ...links))(mode);

  it('has a place for each, on top of no other', () => {
    expect(layout.groups).toHaveLength(60);
    expect(overlappingBoxes(layout.groups)).toEqual([]);
  });

  it('is the same each time that it is worked out', () => {
    expect(placesIn(groupLayouts(groupsOf(files, ...links))(mode))).toEqual(placesIn(layout));
  });

  it('has a line for each two that are linked, behind no box', () => {
    expect(layout.lines).toHaveLength(39);
    expect(linesBehindBoxes(linesOf(layout), layout.groups)).toEqual([]);
    expect(linesOnTop(linesOf(layout))).toEqual([]);
  });
});

describe.each(BOTH)('the map of a small box that very many others use, %s', (mode) => {
  const layoutFor = (boxes: number): GroupLayout =>
    groupLayouts(reviewOf(usedByMany(boxes)).groupedFiles)(mode);

  it('has all their lines, of which some run behind boxes and all others are free', () => {
    const layout = layoutFor(40);
    const lines = linesOf(layout);
    const behind = linesBehindBoxes(lines, layout.groups).map(([line]) => layout.lines[line]);

    expect(layout.groups).toHaveLength(40);
    expect(layout.lines).toHaveLength(39);
    expect(behind.length).toBeGreaterThan(0);
    expect(behind.filter((line) => line?.hasFreeWay !== false)).toEqual([]);
    expect(linesOnTop(lines.filter((_, i) => layout.lines[i]?.hasFreeWay))).toEqual([]);
  });

  it('has a free way for each line while its edges have room for them', () => {
    const layout = layoutFor(28);

    expect(layout.lines).toHaveLength(27);
    expect(layout.lines.every(({ hasFreeWay }) => hasFreeWay)).toBe(true);
  });
});
