import { describe, expect, it } from 'vitest';
import {
  isFree,
  laneAt,
  laneGridOf,
  lineCrossing,
  lineIn,
  NONE,
  pointAt,
  putLine,
  takeLineOut,
  Way,
  type LaneGrid,
} from '../../../src/map/boxes/lane-grid.js';
import { boxAt } from '../../helpers/box-at.js';

/** The places from `from` to `to` where a line may go up or down, at this height. */
function freeAcross(grid: LaneGrid, y: number, [from, to]: readonly [number, number]): number[] {
  const places = Array.from({ length: (to - from) / 12 + 1 }, (_, i) => from + i * 12);

  return places.filter((x) => isFree(grid, laneAt(grid, { x, y }, Way.down)));
}

describe('the grid for the lines between boxes', () => {
  it('is free from 36 pixels beside a box on, and 72 pixels around everything', () => {
    const grid = laneGridOf([boxAt(0, 0)]);

    expect(freeAcross(grid, 60, [-84, 324])).toEqual([-72, -60, -48, -36, 276, 288, 300, 312]);
    expect(freeAcross(grid, -24, [-36, 36])).toEqual([-36]);
    expect(freeAcross(grid, -36, [0, 36])).toEqual([0, 12, 24, 36]);
    expect(freeAcross(grid, -72, [0, 0])).toEqual([0]);
    expect(freeAcross(grid, -84, [0, 0])).toEqual([]);
    expect(freeAcross(grid, 192, [0, 0])).toEqual([0]);
    expect(freeAcross(grid, 204, [0, 0])).toEqual([]);
  });

  it('has one way between two boxes that are 72 apart, and none between two that are 60 apart', () => {
    expect(freeAcross(laneGridOf([boxAt(0, 0), boxAt(312, 0)]), 60, [0, 552])).toEqual([276]);
    expect(freeAcross(laneGridOf([boxAt(0, 0), boxAt(300, 0)]), 60, [0, 540])).toEqual([]);
  });

  it('counts from the first box, wherever that is', () => {
    const grid = laneGridOf([boxAt(-1200, 2400), boxAt(-720, 2400)]);
    const point = { x: -900, y: 2460 };

    expect(pointAt(grid, laneAt(grid, point, Way.left))).toEqual(point);
    expect(freeAcross(grid, 2460, [-1284, -396])).toEqual([
      ...[-1272, -1260, -1248, -1236],
      ...[-924, -912, -900, -888, -876, -864, -852, -840, -828, -816, -804, -792, -780, -768, -756],
      ...[-444, -432, -420, -408],
    ]);
  });

  it('lets two lines cross in a square, and never share it in the same direction', () => {
    const grid = laneGridOf([boxAt(0, 0)]);
    const at = { x: 288, y: 60 };

    putLine(grid, [laneAt(grid, at, Way.up)], 4);

    expect(isFree(grid, laneAt(grid, at, Way.up))).toBe(false);
    expect(isFree(grid, laneAt(grid, at, Way.down))).toBe(false);
    expect(isFree(grid, laneAt(grid, at, Way.right))).toBe(true);
    expect(lineIn(grid, laneAt(grid, at, Way.down))).toBe(4);
    expect(lineIn(grid, laneAt(grid, at, Way.left))).toBe(NONE);
    expect(lineCrossing(grid, laneAt(grid, at, Way.left))).toBe(4);
  });

  it('has no room for another line where one bends', () => {
    const grid = laneGridOf([boxAt(0, 0)]);
    const at = { x: 288, y: 60 };

    putLine(grid, [laneAt(grid, at, Way.right), laneAt(grid, at, Way.down)], 4);

    expect(Object.values(Way).filter((way) => isFree(grid, laneAt(grid, at, way)))).toEqual([]);
  });

  it('keeps nothing of a line that is taken out', () => {
    const grid = laneGridOf([boxAt(0, 0)]);
    const before = structuredClone(grid);
    const lanes = [Way.right, Way.down].map((way) => laneAt(grid, { x: 288, y: 60 }, way));

    putLine(grid, lanes, 0);

    expect(grid).not.toEqual(before);

    takeLineOut(grid, lanes);

    expect(grid).toEqual(before);
  });

  it('tells more than 32,767 lines apart', () => {
    const grid = laneGridOf([boxAt(0, 0)]);
    const lane = laneAt(grid, { x: 288, y: 60 }, Way.up);

    putLine(grid, [lane], 40_000);

    expect(lineIn(grid, lane)).toBe(40_000);
  });

  it.each([
    ['place across', boxAt(6, 0)],
    ['place down', boxAt(0, 18)],
    ['width', boxAt(0, 0, [250, 120])],
    ['height', boxAt(0, 0, [240, 100.5])],
  ])('refuses a box with a %s that isn’t a multiple of 12', (_, box) => {
    expect(() => laneGridOf([boxAt(480, 0), box])).toThrow('multiple of 12');
  });

  it('is there without a box too', () => {
    const grid = laneGridOf([]);

    expect(isFree(grid, laneAt(grid, { x: 0, y: 0 }, Way.right))).toBe(true);
  });
});
