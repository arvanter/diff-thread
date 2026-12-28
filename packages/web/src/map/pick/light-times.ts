import type { FileGroup } from '../../model/file-groups.js';
import { LinkWay } from '../../model/link-way.js';
import type { LineWidth, Point } from '../boxes/line-shape.js';
import type { Box } from '../layout.js';
import type { Frame } from './frame.js';
import { BAND, DASHES, SPEED, SPOT, TIMES, type LineColor } from './light-values.js';

/** All places and points count from the corner of the map. */
export interface LineOfLight {
  /** In the order in which the map draws them. Between two of them the light goes straight. */
  points: readonly Point[];
  /** As the map draws it, from the corner of `inBox` if it is in one. */
  path: string;
  width: LineWidth;
  color: LineColor;
  way: LinkWay;
  /** The points then come from what is linked with the pick, and end at the pick. */
  isPickAtEnd: boolean;
  /** What stands where the line ends: at the pick this is the box around it, if it has one. */
  ends: { atPick: Frame; far: Frame };
  /** The opened box that it is in. */
  inBox?: FileGroup;
}

export interface Picked {
  /** None when lines were picked. Then `atPick` is either end of a line, and `way` counts from there. */
  thing?: { frame: Frame; isInBox: boolean };
  lines: readonly LineOfLight[];
}

/** From the moment when it begins to be seen to the one when it is gone, in milliseconds. */
export interface Part {
  start: number;
  lasts: number;
}

export interface Light {
  /** Before the first round. The start of each part counts from the end of it. */
  lead: number;
  round: number;
  band?: Part & { frame: Frame };
  lines: readonly (Part & { line: LineOfLight; length: number; isBack: boolean })[];
  /** Where a frame catches the light, around the place where a line ends. */
  spots: readonly (Part & { frame: Frame; at: Point })[];
}

type Clock = (length: number) => number;

interface Run {
  line: LineOfLight;
  length: number;
  isBack: boolean;
  leaves: number;
  arrives: number;
}

interface Waves {
  first: readonly Run[];
  second: readonly Run[];
}

function clockAt(zoom: number): Clock {
  return (length) => (1000 * length * zoom) / SPEED;
}

function lengthOf({ points }: LineOfLight): number {
  return points.reduce((length, { x, y }, index) => {
    const before = points[index - 1] ?? { x, y };

    return length + Math.sqrt((x - before.x) ** 2 + (y - before.y) ** 2);
  }, 0);
}

function pointAt({ points, isPickAtEnd }: LineOfLight, end: keyof LineOfLight['ends']): Point {
  const point = points.at((end === 'atPick') === isPickAtEnd ? -1 : 0);

  if (point === undefined) {
    throw new Error('A line that is lit needs points.');
  }

  return point;
}

function runOf(line: LineOfLight, leaves: number, clock: Clock): Omit<Run, 'isBack'> {
  const length = lengthOf(line);

  return { line, length, leaves, arrives: leaves + clock(length) };
}

function firstWave({ thing, lines }: Picked, clock: Clock): Run[] {
  const left = thing?.frame.place.x ?? Infinity;

  return lines
    .filter(({ way }) => way !== LinkWay.in)
    .map((line) => {
      const leaves = clock(Math.max(0, pointAt(line, 'atPick').x - left));

      return { ...runOf(line, leaves, clock), isBack: line.isPickAtEnd };
    });
}

function secondWave({ lines }: Picked, leaves: number, clock: Clock): Run[] {
  return lines
    .filter(({ way }) => way !== LinkWay.out)
    .map((line) => ({ ...runOf(line, leaves, clock), isBack: !line.isPickAtEnd }));
}

function lineOf({ line, length, isBack, leaves }: Run, clock: Clock): Light['lines'][number] {
  const [longestDash] = DASHES;

  return {
    line,
    length,
    isBack,
    start: leaves - clock(longestDash / 2),
    lasts: clock(length + longestDash),
  };
}

function spotAt(
  line: LineOfLight,
  end: keyof LineOfLight['ends'],
  arrives: number,
): Light['spots'][number] {
  return {
    frame: line.ends[end],
    at: pointAt(line, end),
    start: arrives - SPOT.before,
    lasts: SPOT.lasts,
  };
}

function bandOn(frame: Frame, clock: Clock): NonNullable<Light['band']> {
  return {
    frame,
    start: -clock(BAND.length / 2),
    lasts: clock(frame.place.width + BAND.length),
  };
}

function isSamePlace(one: Box, other: Box): boolean {
  return (['x', 'y', 'width', 'height'] as const).every((side) => one[side] === other[side]);
}

/** A line that begins at the frame of the pick itself has nothing there that could catch it. */
function doesPickCatch({ thing }: Picked, { ends: { atPick } }: LineOfLight): boolean {
  return thing === undefined || (thing.isInBox && !isSamePlace(thing.frame.place, atPick.place));
}

function spotsOf({ first, second }: Waves, picked: Picked): Light['spots'] {
  return [
    ...first.flatMap(({ line, leaves, arrives }) => [
      ...(doesPickCatch(picked, line) ? [spotAt(line, 'atPick', leaves)] : []),
      spotAt(line, 'far', arrives),
    ]),
    ...second.flatMap(({ line, leaves, arrives }) => [
      spotAt(line, 'far', leaves),
      spotAt(line, 'atPick', arrives),
    ]),
  ];
}

function longest(times: readonly number[]): number {
  return Math.max(0, ...times);
}

export function lightOf(picked: Picked, zoom: number): Light {
  const { thing } = picked;
  const clock = clockAt(zoom);
  const first = firstWave(picked, clock);
  const crossing = clock(thing?.frame.place.width ?? 0);
  const firstLasts = longest([crossing, ...first.map(({ arrives }) => arrives)]);
  const isFirstEmpty = thing === undefined && first.length === 0;
  const secondLeaves = isFirstEmpty ? 0 : firstLasts + TIMES.betweenWaves;
  const second = secondWave(picked, secondLeaves, clock);
  const secondArrives = longest(second.map(({ arrives }) => arrives));

  const band = thing && bandOn(thing.frame, clock);
  const lines = [...first, ...second].map((run) => lineOf(run, clock));
  const spots = spotsOf({ first, second }, picked);
  const parts = [...(band ? [band] : []), ...lines, ...spots];

  return {
    lead: TIMES.beforeFirst * Math.max(1, zoom),
    round: longest([
      TIMES.leastRound,
      firstLasts + TIMES.untilAllIsAsBefore,
      secondArrives - secondLeaves + TIMES.untilAllIsAsBefore,
      secondArrives + TIMES.betweenWaves,
      ...parts.map(({ lasts }) => lasts),
    ]),
    ...(band ? { band } : {}),
    lines,
    spots,
  };
}
