import { describe, expect, it } from 'vitest';
import {
  LineWidth,
  nextWider,
  shapeOf,
  widthFor,
  type DrawnLine,
  type LineShape,
} from '../../../src/map/boxes/line-shape.js';

type Place = [x: number, y: number];

function shape(
  places: readonly Place[],
  { width = LineWidth.link, isStartUsed = false, isEndUsed = true }: Partial<DrawnLine> = {},
): LineShape {
  return shapeOf({ points: places.map(([x, y]) => ({ x, y })), width, isStartUsed, isEndUsed });
}

describe('the width of a line between two boxes', () => {
  it.each([
    [1, LineWidth.link],
    [2, LineWidth.lit],
    [7, LineWidth.lit],
    [8, LineWidth.strong],
    [31, LineWidth.strong],
    [32, LineWidth.stripe],
    [500, LineWidth.stripe],
  ])('for %i links is “%s”', (links, width) => {
    expect(widthFor(links)).toBe(width);
  });
});

describe('the shape of a line between two boxes', () => {
  it('has a head at the box that is used, a dot at the other one, and stops inside the head', () => {
    expect(
      shape([
        [0, 60],
        [100, 60],
      ]),
    ).toEqual({
      line: 'M0 60L93 60',
      heads: 'M100 60l-10 -5.5 0 11z',
      dots: 'M-3 60a3 3 0 1 0 6 0a3 3 0 1 0 -6 0',
    });
  });

  it('has a head at the first box when only that one is used', () => {
    expect(
      shape(
        [
          [0, 60],
          [100, 60],
        ],
        { isStartUsed: true, isEndUsed: false },
      ),
    ).toEqual({
      line: 'M7 60L100 60',
      heads: 'M0 60l10 5.5 0 -11z',
      dots: 'M97 60a3 3 0 1 0 6 0a3 3 0 1 0 -6 0',
    });
  });

  it('has two heads and no dot when both boxes are used', () => {
    expect(
      shape(
        [
          [0, 60],
          [100, 60],
        ],
        { isStartUsed: true },
      ),
    ).toEqual({
      line: 'M7 60L93 60',
      heads: 'M0 60l10 5.5 0 -11zM100 60l-10 -5.5 0 11z',
      dots: '',
    });
  });

  it.each([
    ['right', { x: 100, y: 0 }, { line: 'M0 0L93 0', heads: 'M100 0l-10 -5.5 0 11z' }],
    ['down', { x: 0, y: 100 }, { line: 'M0 0L0 93', heads: 'M0 100l-5.5 -10 11 0z' }],
    ['left', { x: -100, y: 0 }, { line: 'M0 0L-93 0', heads: 'M-100 0l10 5.5 0 -11z' }],
    ['up', { x: 0, y: -100 }, { line: 'M0 0L0 -93', heads: 'M0 -100l5.5 10 -11 0z' }],
  ])('has a head that points the way its last piece runs, here %s', (_, { x, y }, drawn) => {
    expect(
      shape([
        [0, 0],
        [x, y],
      ]),
    ).toMatchObject(drawn);
  });

  it('has heads that point the way its first and its last piece run, on a line with corners', () => {
    expect(
      shape(
        [
          [0, 0],
          [36, 0],
          [36, 100],
          [72, 100],
        ],
        { isStartUsed: true },
      ),
    ).toEqual({
      line: 'M7 0L27 0Q36 0 36 9L36 91Q36 100 45 100L65 100',
      heads: 'M0 0l10 5.5 0 -11zM72 100l-10 -5.5 0 11z',
      dots: '',
    });
  });

  it('has corners that are all as round', () => {
    expect(
      shape([
        [0, 0],
        [60, 0],
        [60, 100],
        [200, 100],
      ]).line,
    ).toBe('M0 0L51 0Q60 0 60 9L60 91Q60 100 69 100L193 100');
  });

  it('shares a piece that is too short for two such corners between them', () => {
    expect(
      shape([
        [0, 0],
        [60, 0],
        [60, 12],
        [120, 12],
      ]).line,
    ).toBe('M0 0L54 0Q60 0 60 6L60 6Q60 12 66 12L113 12');
  });

  it('bends beside a slanted piece as far away as on others, counted across or down, whichever is longer', () => {
    expect(
      shape([
        [0, 0],
        [36, 0],
        [168, 84],
        [204, 84],
      ]).line,
    ).toBe('M0 0L27 0Q36 0 45 5.7L159 78.3Q168 84 177 84L197 84');
    expect(
      shape([
        [0, 0],
        [0, 36],
        [-50, 136],
        [-50, 172],
      ]).line,
    ).toBe('M0 0L0 27Q0 36 -4.5 45L-45.5 127Q-50 136 -50 145L-50 165');
  });

  it.each([
    [LineWidth.link, 'M100 0l-10 -5.5 0 11z', 'M-3 0a3 3 0 1 0 6 0a3 3 0 1 0 -6 0'],
    [LineWidth.lit, 'M100 0l-10.5 -6 0 12z', 'M-3 0a3 3 0 1 0 6 0a3 3 0 1 0 -6 0'],
    [LineWidth.strong, 'M100 0l-12 -6.5 0 13z', 'M-3.5 0a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0 -7 0'],
    [LineWidth.stripe, 'M100 0l-14 -7.5 0 15z', 'M-4 0a4 4 0 1 0 8 0a4 4 0 1 0 -8 0'],
  ])('has a head and a dot that grow with it, here for “%s”', (width, heads, dots) => {
    expect(
      shape(
        [
          [0, 0],
          [100, 0],
        ],
        { width },
      ),
    ).toEqual({ line: 'M0 0L93 0', heads, dots });
  });

  it('has a level or an upright head beside a slanted piece too, whichever is closer', () => {
    const headsAt = (x: number, y: number): string =>
      shape([
        [0, 0],
        [x, y],
      ]).heads;

    expect([headsAt(132, 84), headsAt(-50, 100)]).toEqual([
      'M132 84l-10 -5.5 0 11z',
      'M-50 100l-5.5 -10 11 0z',
    ]);
  });

  it('is the same when one of its points is there twice', () => {
    expect(
      shape(
        [
          [0, 0],
          [0, 0],
          [60, 0],
          [60, 0],
          [60, 100],
          [60, 100],
        ],
        { isStartUsed: true },
      ),
    ).toEqual({
      line: 'M7 0L51 0Q60 0 60 9L60 93',
      heads: 'M0 0l10 5.5 0 -11zM60 100l-5.5 -10 11 0z',
      dots: '',
    });
  });

  it('bends the same wherever it is', () => {
    const lineAt = (y: number): string =>
      shape([
        [0, y],
        [36, y],
        [276, y + 36],
        [312, y + 36],
      ]).line;

    expect([lineAt(0), lineAt(12)]).toEqual([
      'M0 0L27 0Q36 0 45 1.4L267 34.7Q276 36 285 36L305 36',
      'M0 12L27 12Q36 12 45 13.4L267 46.7Q276 48 285 48L305 48',
    ]);
  });

  it('needs two points', () => {
    expect(() => shape([[0, 0]])).toThrow('A line needs at least two points.');
    expect(() =>
      shape([
        [0, 0],
        [0, 0],
      ]),
    ).toThrow('A line needs at least two points.');
  });
});

describe('the next wider width of a line', () => {
  it.each([
    [LineWidth.link, LineWidth.lit],
    [LineWidth.lit, LineWidth.strong],
    [LineWidth.strong, LineWidth.stripe],
    [LineWidth.stripe, LineWidth.stripe],
  ])('is, after “%s”, “%s”', (width, wider) => {
    expect(nextWider(width)).toBe(wider);
  });
});
