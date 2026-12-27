import { STROKE } from '../../ui/values.js';
import type { Box } from '../layout.js';

export type Point = Pick<Box, 'x' | 'y'>;

export const LineWidth = {
  link: 'link',
  lit: 'lit',
  strong: 'strong',
  stripe: 'stripe',
} as const;

export type LineWidth = (typeof LineWidth)[keyof typeof LineWidth];

export interface DrawnLine {
  /** From the box with the lower number to the other, with only the corners between. The first and last piece are level or upright. */
  points: readonly Point[];
  width: LineWidth;
  isStartUsed: boolean;
  isEndUsed: boolean;
}

/** Each as the `d` of an SVG path, empty when there is nothing to draw. */
export interface LineShape {
  line: string;
  heads: string;
  dots: string;
}

const NEXT_WIDER: Readonly<Record<LineWidth, LineWidth>> = {
  [LineWidth.link]: LineWidth.lit,
  [LineWidth.lit]: LineWidth.strong,
  [LineWidth.strong]: LineWidth.stripe,
  [LineWidth.stripe]: LineWidth.stripe,
};

const CORNER = 9;
const HEAD = { length: 10, side: 5.5 };
const DOT = 3;
const LINE_ENDS_BEFORE_TIP = 7;
const WIDTH_OF_THESE_SIZES = 1.6;
const GROWTH_PER_PIXEL = 0.16;

/** For the links of both ways together. */
export function widthFor(links: number): LineWidth {
  if (links < 2) {
    return LineWidth.link;
  }

  if (links < 8) {
    return LineWidth.lit;
  }

  return links < 32 ? LineWidth.strong : LineWidth.stripe;
}

export function nextWider(width: LineWidth): LineWidth {
  return NEXT_WIDER[width];
}

function inHalves(size: number, width: LineWidth): number {
  return Math.round(2 * size * (1 + (STROKE[width] - WIDTH_OF_THESE_SIZES) * GROWTH_PER_PIXEL)) / 2;
}

function pathOf(command: string, ...numbers: readonly number[]): string {
  return command + numbers.map((each) => String(Math.round(each * 10) / 10)).join(' ');
}

function longerSide(from: Point, to: Point): number {
  return Math.max(Math.abs(to.x - from.x), Math.abs(to.y - from.y));
}

function towards(from: Point, to: Point, by: number): Point {
  const whole = longerSide(from, to);

  return {
    x: from.x + ((to.x - from.x) * by) / whole,
    y: from.y + ((to.y - from.y) * by) / whole,
  };
}

function cornerAt(before: Point, corner: Point, after: Point): string {
  const by = Math.min(CORNER, longerSide(before, corner) / 2, longerSide(corner, after) / 2);
  const [start, end] = [towards(corner, before, by), towards(corner, after, by)];

  return pathOf('L', start.x, start.y) + pathOf('Q', corner.x, corner.y, end.x, end.y);
}

function levelOrUpright(from: Point, to: Point): [across: number, down: number] {
  const [across, down] = [to.x - from.x, to.y - from.y];

  return Math.abs(across) < Math.abs(down) ? [0, Math.sign(down)] : [Math.sign(across), 0];
}

function headAt(tip: Point, from: Point, width: LineWidth): string {
  const [across, down] = levelOrUpright(from, tip);
  const [length, side] = [inHalves(HEAD.length, width), inHalves(HEAD.side, width)];
  const back = [-length * across - side * down, -length * down - side * across] as const;

  return `${pathOf('M', tip.x, tip.y)}${pathOf('l', ...back, 2 * side * down, 2 * side * across)}z`;
}

function dotAt({ x, y }: Point, width: LineWidth): string {
  const radius = inHalves(DOT, width);
  const halfway = (across: number): string => pathOf('a', radius, radius, 0, 1, 0, across, 0);

  return pathOf('M', x - radius, y) + halfway(2 * radius) + halfway(-2 * radius);
}

export function withoutRepeats(points: readonly Point[]): Point[] {
  return points.filter(({ x, y }, index) => {
    const before = points[index - 1];

    return before?.x !== x || before.y !== y;
  });
}

export function shapeOf(drawn: DrawnLine): LineShape {
  const { width, isStartUsed, isEndUsed } = drawn;
  const points = withoutRepeats(drawn.points);
  const [start, second] = points;
  const [secondLast, end] = points.slice(-2);

  if (
    start === undefined ||
    second === undefined ||
    secondLast === undefined ||
    end === undefined
  ) {
    throw new Error('A line needs at least two points.');
  }

  const corners = points
    .slice(1, -1)
    .map((corner, index) => cornerAt(points[index] ?? start, corner, points[index + 2] ?? end));
  const [first, last] = [
    isStartUsed ? towards(start, second, LINE_ENDS_BEFORE_TIP) : start,
    isEndUsed ? towards(end, secondLast, LINE_ENDS_BEFORE_TIP) : end,
  ];
  const ends = [
    { at: start, from: second, isUsed: isStartUsed },
    { at: end, from: secondLast, isUsed: isEndUsed },
  ];

  return {
    line: pathOf('M', first.x, first.y) + corners.join('') + pathOf('L', last.x, last.y),
    heads: ends.flatMap(({ at, from, isUsed }) => (isUsed ? headAt(at, from, width) : [])).join(''),
    dots: ends.flatMap(({ at, isUsed }) => (isUsed ? [] : dotAt(at, width))).join(''),
  };
}
