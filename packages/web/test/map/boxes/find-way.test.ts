import { describe, expect, it } from 'vitest';
import { priceOf, takePlace } from '../../../src/map/boxes/box-edges.js';
import {
  findWay,
  holdWay,
  letGoOf,
  waySearchFor,
  type FoundWay,
  type WaySearch,
} from '../../../src/map/boxes/find-way.js';
import {
  laneAt,
  NONE,
  pointAt,
  putLine,
  STEP,
  type Point,
  Way,
} from '../../../src/map/boxes/lane-grid.js';
import type { Box } from '../../../src/map/layout.js';
import { boxAt } from '../../helpers/box-at.js';

type Places = readonly (readonly [x: number, y: number])[];

const mirrored = ({ x, width, ...box }: Box): Box => ({ ...box, x: -x - width, width });

/** From one box to the other, with only the corners between. */
function placesOf({ grid }: WaySearch, { lanes, out, into }: FoundWay): Places {
  const corners = lanes.filter((lane, i) => i > 0 && lane % 4 !== (lanes[i - 1] ?? NONE) % 4);

  return [out.at, ...corners.map((lane) => pointAt(grid, lane)), into.at].map(({ x, y }) => [x, y]);
}

function wayBetween(search: WaySearch, from = 0, to = 1): Places | undefined {
  const { way } = findWay(search, from, to);

  return way && placesOf(search, way);
}

function foundWay(search: WaySearch, from: number, to: number): FoundWay {
  const { way } = findWay(search, from, to);

  if (way === undefined) {
    throw new Error('no way');
  }

  return way;
}

const between = (...boxes: Box[]): Places | undefined => wayBetween(waySearchFor(boxes));

/** Another line, straight down or to the right, from one place to the other. */
function putAcross({ grid }: WaySearch, from: Point, to: Point): void {
  const way = from.x === to.x ? Way.down : Way.right;
  const lanes: number[] = [];

  for (let { x, y } = from; x <= to.x && y <= to.y;) {
    lanes.push(laneAt(grid, { x, y }, way));
    [x, y] = way === Way.down ? [x, y + STEP] : [x + STEP, y];
  }

  putLine(grid, lanes, 7);
}

describe('the way of a line between two boxes', () => {
  it('is straight from middle to middle when they face each other', () => {
    expect(between(boxAt(0, 0), boxAt(480, 0))).toEqual([
      [240, 60],
      [480, 60],
    ]);
    expect(between(boxAt(0, 240), boxAt(0, 0))).toEqual([
      [120, 240],
      [120, 120],
    ]);
  });

  it('has one corner or two, whichever is cheaper: a bend costs as much as five steps', () => {
    expect(between(boxAt(0, 0), boxAt(480, 120, [240, 144]))).toEqual([
      [240, 60],
      [600, 60],
      [600, 120],
    ]);
    expect(between(boxAt(0, 0), boxAt(480, 120, [264, 120]))).toEqual([
      [240, 60],
      [444, 60],
      [444, 180],
      [480, 180],
    ]);
  });

  it('is straight beside the middle of two sides, until two bends are cheaper', () => {
    expect(between(boxAt(0, 0, [240, 288]), boxAt(480, 108, [240, 288]))).toHaveLength(2);
    expect(between(boxAt(0, 0, [240, 288]), boxAt(480, 132, [240, 288]))).toEqual([
      [240, 144],
      [444, 144],
      [444, 276],
      [480, 276],
    ]);
  });

  it('has no room to bend when the boxes are 72 pixels apart', () => {
    expect(between(boxAt(0, 0), boxAt(312, 0))).toEqual([
      [240, 60],
      [312, 60],
    ]);
  });

  it('may be further off the middle at the top and bottom than at a side', () => {
    const below = (offBy: number): Box => boxAt(offBy, 1368, [1248, 1248]);

    expect(between(boxAt(0, 0, [1248, 1248]), below(588))).toHaveLength(2);
    expect(between(boxAt(0, 0, [1248, 1248]), below(612))).toHaveLength(4);
  });

  it('goes around a box that stands between them, on the shorter side', () => {
    const [one, other] = [boxAt(0, 0), boxAt(960, 0)];
    const [low, high] = [boxAt(480, -24, [240, 240]), boxAt(480, -96, [240, 240])];

    expect(between(one, other, low)).toEqual([
      [240, 60],
      [444, 60],
      [444, -60],
      [1080, -60],
      [1080, 0],
    ]);
    expect(between(one, other, high)).toEqual([
      [240, 60],
      [444, 60],
      [444, 180],
      [1080, 180],
      [1080, 120],
    ]);
  });

  it('goes around it on the same side in a mirror', () => {
    const boxes = [boxAt(0, 0), boxAt(960, 0), boxAt(480, -24, [240, 240])];

    expect(between(...boxes.map(mirrored))).toEqual([
      [-240, 60],
      [-444, 60],
      [-444, -60],
      [-1080, -60],
      [-1080, 0],
    ]);
  });

  it('never comes nearer to a box than 36 pixels, but for its two ends, which are straight', () => {
    const boxes = [boxAt(0, 0), boxAt(960, 0), boxAt(480, -24, [240, 240])];
    const search = waySearchFor(boxes);
    const { lanes, out, into } = foundWay(search, 0, 1);
    const points = lanes.map((lane) => pointAt(search.grid, lane));

    expect(points.length).toBeGreaterThan(50);

    for (const { x, y } of points) {
      expect(
        boxes.filter(
          (box) =>
            x > box.x - 36 &&
            x < box.x + box.width + 36 &&
            y > box.y - 36 &&
            y < box.y + box.height + 36,
        ),
      ).toEqual([]);
    }

    expect(out.at).toEqual({ x: 240, y: 60 });
    expect(points[0]).toEqual({ x: 276, y: 60 });
    expect(into.at).toEqual({ x: 1080, y: 0 });
    expect(points.at(-1)).toEqual({ x: 1080, y: -36 });
  });

  it('leaves no place whose first square is too near to another box', () => {
    const [box, above] = [boxAt(0, 0), boxAt(96, -600, [360, 120])];

    expect(between(box, above)).toEqual([
      [240, 60],
      [276, 60],
      [276, -480],
    ]);
    expect(between(box, above, boxAt(288, 72, [120, 240]))).toEqual([
      [240, 36],
      [276, 36],
      [276, -480],
    ]);
  });
});

describe('the way of a line where other lines are', () => {
  const facing = (gap = 240, height = 120): WaySearch =>
    waySearchFor([boxAt(0, 0, [240, height]), boxAt(240 + gap, 0, [240, height])]);

  it('goes around another line when that is cheaper than to cross it', () => {
    const search = facing();

    putAcross(search, { x: 360, y: 24 }, { x: 360, y: 144 });

    expect(wayBetween(search)).toEqual([
      [240, 60],
      [336, 60],
      [336, 12],
      [444, 12],
      [444, 60],
      [480, 60],
    ]);
  });

  it('crosses it when the way around is dearer', () => {
    const search = facing();

    putAcross(search, { x: 360, y: 0 }, { x: 360, y: 144 });

    expect(wayBetween(search)).toEqual([
      [240, 60],
      [480, 60],
    ]);
  });

  it('pays nothing for a line that crosses its first square', () => {
    const search = facing();

    putAcross(search, { x: 276, y: 48 }, { x: 276, y: 72 });

    expect(wayBetween(search)).toEqual([
      [240, 60],
      [480, 60],
    ]);
  });

  it('pays for one that crosses its last square', () => {
    const search = facing();

    putAcross(search, { x: 444, y: 48 }, { x: 444, y: 72 });

    expect(wayBetween(search)).toEqual([
      [240, 84],
      [480, 84],
    ]);
  });

  it('doesn’t bend where another line crosses', () => {
    const search = waySearchFor([boxAt(0, 0), boxAt(480, 360, [240, 144])]);

    expect(wayBetween(search)?.[1]).toEqual([600, 60]);

    putAcross(search, { x: 600, y: 60 }, { x: 600, y: 60 });

    expect(wayBetween(search)).toEqual([
      [240, 60],
      [588, 60],
      [588, 360],
    ]);
  });

  it('moves away from another line when it would run right beside it for 12 steps', () => {
    const [short, long] = [facing(), facing()];

    putAcross(short, { x: 300, y: 48 }, { x: 420, y: 48 });
    putAcross(long, { x: 300, y: 48 }, { x: 432, y: 48 });

    expect(wayBetween(short)?.[0]).toEqual([240, 60]);
    expect(wayBetween(long)).toEqual([
      [240, 72],
      [480, 72],
    ]);
  });

  it('pays once to run between two others', () => {
    const search = facing(480, 144);

    for (const y of [60, 84]) {
      putAcross(search, { x: 300, y }, { x: 528, y });
    }

    expect(wayBetween(search)).toEqual([
      [240, 72],
      [720, 72],
    ]);
  });

  it('never shares a square with another line in the same direction', () => {
    const search = facing();

    putAcross(search, { x: 300, y: 60 }, { x: 324, y: 60 });

    expect(wayBetween(search)).toEqual([
      [240, 48],
      [480, 48],
    ]);
  });

  it('begins beside another line that runs through its first square in the same direction', () => {
    const search = facing();

    putLine(search.grid, [laneAt(search.grid, { x: 276, y: 60 }, Way.right)], 7);

    expect(wayBetween(search)).toEqual([
      [240, 72],
      [480, 72],
    ]);
  });

  it('has its two places on the edges for itself while it is held', () => {
    const search = facing();
    const way = foundWay(search, 0, 1);

    holdWay(search, way, 3);

    expect(priceOf(search.edges, way.out)).toBeUndefined();
    expect(priceOf(search.edges, way.into)).toBeUndefined();

    letGoOf(search, way);

    expect(priceOf(search.edges, way.out)).toBe(0);
    expect(priceOf(search.edges, way.into)).toBe(0);
  });

  it('can’t be held when another line has come in its way since', () => {
    const search = facing();
    const way = foundWay(search, 0, 1);

    holdWay(search, foundWay(search, 0, 1), 3);

    expect(() => {
      holdWay(search, way, 4);
    }).toThrow('Another line has come in this way since it was found');
  });

  it('leaves its squares and places to others when it is let go of', () => {
    const search = facing();
    const straight = [
      [240, 60],
      [480, 60],
    ];
    const way = foundWay(search, 0, 1);

    holdWay(search, way, 3);

    expect(wayBetween(search)).toEqual([
      [240, 84],
      [480, 84],
    ]);

    letGoOf(search, way);

    expect(wayBetween(search)).toEqual(straight);
  });
});

describe('of ways with the same price, the one that is found first', () => {
  it('turns right and not left when over and under are as far, and go to the same place', () => {
    expect(between(boxAt(0, 0), boxAt(960, 0), boxAt(480, 0))).toEqual([
      [240, 60],
      [444, 60],
      [444, 156],
      [924, 156],
      [924, 60],
      [960, 60],
    ]);
  });

  it('leaves by the top when over and under are as far', () => {
    expect(between(boxAt(0, 0), boxAt(960, 0), boxAt(480, -60, [240, 240]))).toEqual([
      [120, 0],
      [120, -96],
      [1080, -96],
      [1080, 0],
    ]);
  });

  it('bends as late as it can', () => {
    expect(between(boxAt(0, 0), boxAt(480, 96))).toEqual([
      [240, 60],
      [444, 60],
      [444, 156],
      [480, 156],
    ]);
  });

  it('ends at the place that it reaches first', () => {
    expect(between(boxAt(0, 0), boxAt(480, 120))).toEqual([
      [240, 60],
      [600, 60],
      [600, 120],
    ]);
    expect(between(boxAt(0, 0), boxAt(480, 24))).toEqual([
      [240, 60],
      [480, 60],
    ]);
  });
});

describe('the search for a way', () => {
  it('looks at no more places than it needs', () => {
    const boxes = [boxAt(0, 0), boxAt(960, 0), boxAt(480, -24, [240, 240])];

    expect(findWay(waySearchFor(boxes), 0, 1).looked).toBe(4805);
  });

  it('ends at the box it leads to, also after a search that led to a nearer one', () => {
    const search = waySearchFor([boxAt(0, 0), boxAt(480, 0), boxAt(960, 360)]);

    expect(wayBetween(search, 0, 1)?.at(-1)).toEqual([480, 60]);
    expect(wayBetween(search, 0, 2)?.at(-1)).toEqual([960, 420]);
  });

  it('gives what it gives in a new search with the same lines held', () => {
    const boxes = [boxAt(0, 0), boxAt(480, 0, [240, 240]), boxAt(960, 0), boxAt(480, 480)];
    const [search, other] = [waySearchFor(boxes), waySearchFor(boxes)];
    const ways = [1, 2, 3].map((to, line) => {
      const way = foundWay(search, 0, to);

      holdWay(search, way, line);

      return way;
    });

    ways.slice(1, 2).forEach((way) => {
      letGoOf(search, way);
    });
    [ways.slice(0, 1), ways.slice(2)].flat().forEach((way, line) => {
      holdWay(other, way, line);
    });

    expect(findWay(search, 1, 3)).toEqual(findWay(other, 1, 3));
    expect(findWay(search, 0, 2)).toEqual(findWay(other, 0, 2));
  });

  it('can’t begin at a box that isn’t there, or lead to one', () => {
    const search = waySearchFor([boxAt(0, 0), boxAt(480, 0)]);

    expect(() => findWay(search, 0, 2)).toThrow('There is no box 2');
    expect(() => findWay(search, -1, 0)).toThrow('There is no box -1');
  });

  it('goes on after the first end when another one is cheaper', () => {
    const search = waySearchFor([boxAt(0, 0), boxAt(480, 0)]);
    const besideTheMiddle = search.edges.places[1]?.filter(
      ({ at: { x, y } }) => x === 480 && y === 72,
    );

    expect(besideTheMiddle).toHaveLength(1);

    besideTheMiddle?.forEach((place) => {
      takePlace(search.edges, place);
    });

    expect(wayBetween(search)).toEqual([
      [240, 48],
      [480, 48],
    ]);
  });

  it('gives what it gives alone when the same arrays were used before', () => {
    const boxes = [boxAt(0, 0), boxAt(480, 360), boxAt(960, 0), boxAt(480, -120)];
    const search = waySearchFor(boxes);
    const pairs = [
      [0, 1],
      [0, 2],
      [1, 3],
      [2, 3],
    ] as const;

    for (const [from, to] of [...pairs, ...pairs]) {
      expect(findWay(search, from, to)).toEqual(findWay(waySearchFor(boxes), from, to));
    }
  });

  it('finds none out of a ring of boxes, and says how many places it looked at', () => {
    const ring = [
      ...[boxAt(-240, -240, [528, 120]), boxAt(-240, 168, [528, 120])],
      ...[boxAt(-240, -96, [120, 240]), boxAt(168, -96, [120, 240])],
    ];
    const search = waySearchFor([boxAt(0, 0, [48, 48]), boxAt(600, -36, [120, 120]), ...ring]);
    const found = findWay(search, 0, 1);

    expect(found.way).toBeUndefined();
    expect(found.looked).toBe(1400);
    expect(findWay(search, 1, 0).way).toBeUndefined();
    expect(findWay(search, 2, 1).way).toBeDefined();
  });

  it('finds none to or from a box whose places are all taken', () => {
    const search = waySearchFor([boxAt(0, 0), boxAt(480, 0)]);

    for (const place of search.edges.places[1] ?? []) {
      takePlace(search.edges, place);
    }

    expect(findWay(search, 0, 1).way).toBeUndefined();
    expect(findWay(search, 1, 0)).toEqual({ looked: 0 });
  });

  it('gives up a way that costs 65,536 or more', () => {
    const apart = (steps: number): Box[] => [boxAt(0, 0), boxAt(240 + 72 + steps * STEP, 0)];

    expect(between(...apart(3276))).toHaveLength(2);
    expect(between(...apart(3277))).toBeUndefined();
  });

  it('counts the place where it ends too', () => {
    const search = (steps: number): WaySearch => {
      const apart = waySearchFor([boxAt(0, 0), boxAt(240 + 72 + steps * STEP, 0)]);

      apart.edges.places[1]
        ?.filter(({ at }) => at.y === 60 && at.x > 240)
        .forEach((place) => {
          takePlace(apart.edges, place);
        });

      return apart;
    };

    expect(wayBetween(search(3268))).toHaveLength(2);
    expect(wayBetween(search(3269))).toBeUndefined();
  });
});
