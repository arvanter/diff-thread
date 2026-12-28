import { describe, expect, it } from 'vitest';
import { LineWidth, type Point } from '../../../src/map/boxes/line-shape.js';
import { FrameKind, type Frame } from '../../../src/map/pick/frame.js';
import {
  lightOf,
  type Light,
  type LineOfLight,
  type Part,
  type Picked,
} from '../../../src/map/pick/light-times.js';
import { LinkWay } from '../../../src/model/link-way.js';

const HALF_ON_LINE = 45;
const HALF_ON_PICK = 95;

const PICK: Frame = { place: { x: 100, y: 0, width: 190, height: 40 }, kind: FrameKind.card };
const AROUND: Frame = { place: { x: 5, y: -50, width: 380, height: 200 }, kind: FrameKind.box };
const RIGHT: Frame = { place: { x: 670, y: 0, width: 190, height: 40 }, kind: FrameKind.box };
const LEFT: Frame = { place: { x: -280, y: 0, width: 190, height: 40 }, kind: FrameKind.box };

const THING = { frame: PICK, isInBox: false };

function line(points: readonly Point[], given: Partial<LineOfLight>): LineOfLight {
  return {
    points,
    path: '',
    width: LineWidth.lit,
    color: LinkWay.out,
    way: LinkWay.out,
    isPickAtEnd: false,
    ends: { atPick: PICK, far: RIGHT },
    ...given,
  };
}

/** From the right edge of the pick, 380 long. */
const OUT = line(
  [
    { x: 290, y: 20 },
    { x: 670, y: 20 },
  ],
  {},
);
/** To the left edge of the pick, 190 long. */
const IN = line(
  [
    { x: -90, y: 20 },
    { x: 100, y: 20 },
  ],
  { way: LinkWay.in, isPickAtEnd: true, ends: { atPick: PICK, far: LEFT } },
);

function pick(...lines: readonly LineOfLight[]): Picked {
  return { thing: THING, lines };
}

/** When the middle of a light is at both ends of its way. */
function middleOf({ start, lasts }: Part, half: number, zoom = 1): number[] {
  const early = (1000 * half * zoom) / 190;

  return [start + early, start + lasts - early].map(Math.round);
}

function runs(light: Light, zoom = 1): unknown[] {
  return light.lines.map(({ isBack, length, ...part }) => ({
    isBack,
    length,
    times: middleOf(part, HALF_ON_LINE, zoom),
  }));
}

function caught(light: Light): unknown[] {
  return light.spots.map(({ frame, at, start, lasts }) => ({
    frame,
    at: [at.x, at.y],
    arrives: Math.round(start + 400),
    lasts,
  }));
}

describe('the times of the light on a pick', () => {
  it('cross the pick first, a second for each 190 pixels', () => {
    const { band } = lightOf(pick(OUT, IN), 1);

    expect(band?.frame).toBe(PICK);
    expect(band && middleOf(band, HALF_ON_PICK)).toEqual([0, 1000]);
  });

  it('go out where the light on the pick has come to, and come in after the last one has arrived', () => {
    const light = lightOf(pick(OUT, IN), 1);

    expect(runs(light)).toEqual([
      { isBack: false, length: 380, times: [1000, 3000] },
      { isBack: false, length: 190, times: [3200, 4200] },
    ]);
    expect(light.round).toBe(4600);
  });

  it('let what a line leads to catch the light, and the pick when it comes in', () => {
    expect(caught(lightOf(pick(OUT, IN), 1))).toEqual([
      { frame: RIGHT, at: [670, 20], arrives: 3000, lasts: 1500 },
      { frame: LEFT, at: [-90, 20], arrives: 3200, lasts: 1500 },
      { frame: PICK, at: [100, 20], arrives: 4200, lasts: 1500 },
    ]);
  });

  it('are the crossing alone without a line', () => {
    const light = lightOf(pick(), 1);

    expect([light.round, light.lines, light.spots]).toEqual([2600, [], []]);
  });

  it('are never shorter than 2.4 seconds', () => {
    const small = { ...PICK, place: { ...PICK.place, width: 19 } };

    expect(lightOf({ thing: { frame: small, isInBox: false }, lines: [] }, 1).round).toBe(2400);
  });

  it('are as long as the longer wave needs until all is as before', () => {
    const long = { ...IN, points: [{ x: -850, y: 20 }, ...IN.points.slice(1)] };

    expect(lightOf(pick(long), 1).round).toBe(6600);
  });

  it('are the same for a line that the map draws from its other end', () => {
    const turned = { ...OUT, points: [...OUT.points].reverse(), isPickAtEnd: true };
    const light = lightOf(pick(turned), 1);

    expect(runs(light)).toEqual([{ isBack: true, length: 380, times: [1000, 3000] }]);
    expect(caught(light)).toEqual(caught(lightOf(pick(OUT), 1)));
  });

  it('start a line at once that begins further left than the pick', () => {
    const points = [
      { x: 60, y: 20 },
      { x: -130, y: 20 },
    ];

    expect(runs(lightOf(pick(line(points, {})), 1))).toEqual([
      { isBack: false, length: 190, times: [0, 1000] },
    ]);
  });

  it('count each piece of a line, and a slanted one as long as it is', () => {
    const points = [
      { x: 100, y: 40 },
      { x: 100, y: 100 },
      { x: 130, y: 140 },
      { x: 210, y: 140 },
    ];

    expect(runs(lightOf(pick(line(points, {})), 1))).toEqual([
      { isBack: false, length: 190, times: [0, 1000] },
    ]);
  });

  it('are in both waves for a line that goes both ways', () => {
    const light = lightOf(pick({ ...OUT, way: LinkWay.both }), 1);

    expect(runs(light)).toEqual([
      { isBack: false, length: 380, times: [1000, 3000] },
      { isBack: true, length: 380, times: [3200, 5200] },
    ]);
    expect(caught(light)).toEqual([
      { frame: RIGHT, at: [670, 20], arrives: 3000, lasts: 1500 },
      { frame: RIGHT, at: [670, 20], arrives: 3200, lasts: 1500 },
      { frame: PICK, at: [290, 20], arrives: 5200, lasts: 1500 },
    ]);
    expect(light.round).toBe(5400);
  });

  it('let all lines that come in start together, and each arrive when it is there', () => {
    const longer = { ...IN, points: [{ x: -280, y: 20 }, ...IN.points.slice(1)] };
    const light = lightOf(pick(IN, longer), 1);

    expect(runs(light)).toEqual([
      { isBack: false, length: 190, times: [1200, 2200] },
      { isBack: false, length: 380, times: [1200, 3200] },
    ]);
    expect(light.round).toBe(3600);
  });

  it('go on across the box around the pick, which catches the light in both waves', () => {
    const ends = { atPick: AROUND, far: RIGHT };
    const points = [
      { x: 385, y: 20 },
      { x: 575, y: 20 },
    ];
    const both = line(points, { way: LinkWay.both, ends });
    const light = lightOf({ thing: { frame: PICK, isInBox: true }, lines: [both] }, 1);

    expect(runs(light)).toEqual([
      { isBack: false, length: 190, times: [1500, 2500] },
      { isBack: true, length: 190, times: [2700, 3700] },
    ]);
    expect(caught(light)).toEqual([
      { frame: AROUND, at: [385, 20], arrives: 1500, lasts: 1500 },
      { frame: RIGHT, at: [575, 20], arrives: 2500, lasts: 1500 },
      { frame: RIGHT, at: [575, 20], arrives: 2700, lasts: 1500 },
      { frame: AROUND, at: [385, 20], arrives: 3700, lasts: 1500 },
    ]);
  });

  it('leave an opened file without a catch at its own frame, but not at the box around it', () => {
    const own = { place: { ...PICK.place }, kind: FrameKind.box };
    const thing = { frame: { place: PICK.place, kind: FrameKind.box }, isInBox: true };
    const inBox = { ...OUT, ends: { atPick: own, far: RIGHT } };
    const between = { ...OUT, ends: { atPick: AROUND, far: LEFT } };
    const caughtAt = lightOf({ thing, lines: [inBox, between] }, 1).spots.map(({ frame }) => frame);

    expect(caughtAt).toEqual([RIGHT, AROUND, LEFT]);
  });

  it('have no length for a line that has none', () => {
    const point = { x: 290, y: 20 };
    const light = lightOf(pick(line([point, point], {})), 1);

    expect(runs(light)).toEqual([{ isBack: false, length: 0, times: [1000, 1000] }]);
    expect(light.round).toBe(2600);
  });
});

describe('the times of the light on a line that was picked', () => {
  const ends = { atPick: LEFT, far: RIGHT };

  it('are in turns also for a line of no length', () => {
    const point = { x: 290, y: 20 };
    const light = lightOf({ lines: [line([point, point], { way: LinkWay.both, ends })] }, 1);

    expect(runs(light)).toEqual([
      { isBack: false, length: 0, times: [0, 0] },
      { isBack: true, length: 0, times: [200, 200] },
    ]);
  });

  it('have no band, and both ends catch the light', () => {
    const light = lightOf({ lines: [{ ...OUT, ends }] }, 1);

    expect('band' in light).toBe(false);
    expect(runs(light)).toEqual([{ isBack: false, length: 380, times: [0, 2000] }]);
    expect(caught(light)).toEqual([
      { frame: LEFT, at: [290, 20], arrives: 0, lasts: 1500 },
      { frame: RIGHT, at: [670, 20], arrives: 2000, lasts: 1500 },
    ]);
    expect(light.round).toBe(3600);
  });

  it('run along its points and then back when it goes both ways', () => {
    const light = lightOf({ lines: [{ ...OUT, ends, way: LinkWay.both }] }, 1);

    expect(runs(light)).toEqual([
      { isBack: false, length: 380, times: [0, 2000] },
      { isBack: true, length: 380, times: [2200, 4200] },
    ]);
    expect(light.round).toBe(4400);
  });

  it('start at once against its points when only that is the use', () => {
    const light = lightOf({ lines: [{ ...OUT, ends, way: LinkWay.in }] }, 1);

    expect(runs(light)).toEqual([{ isBack: true, length: 380, times: [0, 2000] }]);
    expect(caught(light)).toEqual([
      { frame: RIGHT, at: [670, 20], arrives: 0, lasts: 1500 },
      { frame: LEFT, at: [290, 20], arrives: 2000, lasts: 1500 },
    ]);
  });
});

describe('the times of the light at a zoom', () => {
  it('are half as long at 50 %, but for what a frame needs and the time between the waves', () => {
    const light = lightOf(pick(OUT, IN), 0.5);

    expect(runs(light, 0.5)).toEqual([
      { isBack: false, length: 380, times: [500, 1500] },
      { isBack: false, length: 190, times: [1700, 2200] },
    ]);
    expect(light.spots.map(({ lasts }) => lasts)).toEqual([1500, 1500, 1500]);
    expect(light.round).toBe(3100);
  });

  it('are twice as long at 200 %', () => {
    const light = lightOf(pick(OUT, IN), 2);

    expect(runs(light, 2)).toEqual([
      { isBack: false, length: 380, times: [2000, 6000] },
      { isBack: false, length: 190, times: [6200, 8200] },
    ]);
    expect(light.round).toBe(8400);
  });

  it('leave the band on a pick at 200 % the time that it needs to pass', () => {
    const light = lightOf(pick(), 2);

    expect(light.band && middleOf(light.band, HALF_ON_PICK, 2)).toEqual([0, 2000]);
    expect([light.band?.lasts, light.round]).toEqual([4000, 4000]);
  });

  it.each([
    [0.1, 500],
    [1, 500],
    [2, 1000],
  ])('begin with room for all that is seen before the first light, at %s', (zoom, lead) => {
    const light = lightOf(pick(OUT, IN), zoom);
    const starts = [light.band, ...light.lines, ...light.spots].map((part) => part?.start ?? 0);

    expect(light.lead).toBe(lead);
    expect(Math.min(...starts) + light.lead).toBeGreaterThanOrEqual(0);
  });
});
