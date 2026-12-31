import type { LineLinks } from '../../model/group-links.js';
import { LinkWay } from '../../model/link-way.js';
import { REFERENCE_WORDS } from '../../text/words.js';
import { SPACE, TEXT } from '../../ui/values.js';
import { withoutRepeats, type DrawnLine, type Point } from '../boxes/line-shape.js';
import type { Size } from '../card-text.js';
import type { Box } from '../layout.js';

export interface LitLine extends Pick<DrawnLine, 'points'> {
  /** The numbers of the two boxes that it links. */
  boxes: readonly [number, number];
  /** How many pieces of code at its other end use the pick. */
  ins: number;
  /** How many of them the pick uses. */
  outs: number;
}

export interface OtherLine extends Pick<DrawnLine, 'points'> {
  isFurther: boolean;
}

export interface LinesOnMap {
  lit: readonly LitLine[];
  others: readonly OtherLine[];
  boxes: readonly Box[];
  /** They stick out of their boxes. */
  buttons?: readonly Box[];
  /** How many places are tried for all of them together, `MOST_PLACES` by default. */
  limit?: number;
}

export interface WordsPart {
  text: string;
  way: typeof LinkWay.in | typeof LinkWay.out;
}

interface WordsLook {
  /** Side by side, and not one above the other. */
  isInRow: boolean;
  /** Each has its number on a row of its own. */
  isBroken?: boolean;
  isSmall?: boolean;
}

export interface PlacedWords extends Box, WordsLook {
  parts: readonly WordsPart[];
}

interface WordsSize extends Size {
  rows: number;
  look: WordsLook;
}

interface Piece {
  from: Point;
  to: Point;
  long: number;
  isLevel: boolean;
  /** Along the line, from its start to the middle of the whole line. Below 0 when it comes later. */
  toMiddle: number;
  apart: readonly [atStart: number, atEnd: number];
}

interface Around {
  inTheWay: readonly Box[];
  underneath: readonly { area: Box; cost: number }[];
}

interface Place {
  area: Box;
  look: WordsLook;
  cost: number;
  /** Of two that cost the same, the one with the lower order is better. */
  order: number;
}

interface Spot {
  middle: Place;
  asides: readonly number[];
  around: Around;
}

interface Search {
  best: Place | undefined;
  placesLeft: number;
}

const WIDTH_OF_LETTER = 0.545;
const APART_FROM_BEND = 9;
const APART_FROM_END = 13;
const LINE_INSIDE_WORDS = 9;
const ABOVE_LINE = 6;
const BESIDE_LINE = 1;
const STEP = 2;

export const MOST_PLACES = 1 << 20;

const COST = {
  onFurtherLine: 6000,
  aboveLine: 6000,
  small: 5500,
  furtherRow: 4000,
  notLevel: 2500,
  onFaintLine: 1200,
  aside: 100,
  fromMiddle: 12,
} as const;

function sumOf(numbers: readonly number[]): number {
  return numbers.reduce((sum, each) => sum + each, 0);
}

export function usesInWords({ ins, outs }: Pick<LitLine, 'ins' | 'outs'>): WordsPart[] {
  return [
    ...(ins === 0 ? [] : [{ text: `${REFERENCE_WORDS.in} ${String(ins)}`, way: LinkWay.in }]),
    ...(outs === 0 ? [] : [{ text: `${REFERENCE_WORDS.out} ${String(outs)}`, way: LinkWay.out }]),
  ];
}

/** `referenced` and `by 4`. */
export function brokenWords(text: string): string[] {
  const [first = text, ...rest] = text.split(' ');

  return [first, rest.join(' ')];
}

type Letters = (typeof TEXT)[keyof typeof TEXT];

function widthIn({ size }: Letters): (text: string) => number {
  return (text) => text.length * WIDTH_OF_LETTER * size;
}

function wholeSizes(parts: readonly WordsPart[], letters: Letters): WordsSize[] {
  const { line } = letters;
  const widths = parts.map(({ text }) => widthIn(letters)(text));

  return [
    {
      width: sumOf(widths) + (parts.length - 1) * SPACE.near + 2 * SPACE.tight,
      height: line,
      rows: 1,
      look: { isInRow: true },
    },
    ...(parts.length === 1
      ? []
      : [
          {
            width: Math.max(...widths) + 2 * SPACE.tight,
            height: parts.length * line,
            rows: parts.length,
            look: { isInRow: false },
          },
        ]),
  ];
}

function brokenSize(parts: readonly WordsPart[], letters: Letters): WordsSize {
  const rows = parts.flatMap(({ text }) => brokenWords(text));

  return {
    width: Math.max(...rows.map(widthIn(letters))) + 2 * SPACE.tight,
    height: rows.length * letters.line,
    rows: rows.length,
    look: { isInRow: false, isBroken: true },
  };
}

function smallSizes(parts: readonly WordsPart[]): WordsSize[] {
  return [...wholeSizes(parts, TEXT.label), brokenSize(parts, TEXT.label)].map((size) => ({
    ...size,
    look: { ...size.look, isSmall: true },
  }));
}

/** One after the other, each only for the lines whose words have no place yet. */
const TRIES: readonly ((parts: readonly WordsPart[]) => WordsSize[])[] = [
  (parts) => wholeSizes(parts, TEXT.body),
  (parts) => [brokenSize(parts, TEXT.body), ...smallSizes(parts)],
];

function lengthOf(from: Point, to: Point): number {
  return Math.abs(to.x - from.x) + Math.abs(to.y - from.y);
}

function piecesOf(line: readonly Point[]): Piece[] {
  const points = withoutRepeats(line);
  const ends = points.slice(1).map((to, index) => ({ from: points[index] ?? to, to }));
  const lengths = ends.map(({ from, to }) => lengthOf(from, to));

  return ends.map(({ from, to }, index) => ({
    from,
    to,
    long: lengths[index] ?? 0,
    isLevel: from.y === to.y,
    toMiddle: sumOf(lengths) / 2 - sumOf(lengths.slice(0, index)),
    apart: [
      index === 0 ? APART_FROM_END : APART_FROM_BEND,
      index === ends.length - 1 ? APART_FROM_END : APART_FROM_BEND,
    ],
  }));
}

function asidesFor(width: number): number[] {
  const most = Math.floor(width / 2 - LINE_INSIDE_WORDS);

  return [0, ...Array.from({ length: most }, (_, index) => [-index - 1, index + 1]).flat()];
}

function stepsAlong(
  { long, isLevel, apart }: Piece,
  { width, height }: WordsSize,
): { along: number; above: number }[] {
  const half = (isLevel ? width : height) / 2;
  const first = Math.ceil(half + apart[0]);
  const last = long - half - apart[1];

  if (last < first) {
    return isLevel ? [{ along: long / 2, above: height / 2 + ABOVE_LINE }] : [];
  }

  return Array.from({ length: Math.floor((last - first) / STEP) + 1 }, (_, index) => ({
    along: first + index * STEP,
    above: 0,
  }));
}

function areaAround([from, to]: readonly [Point, Point], { width, height }: Size): Box {
  return {
    x: Math.min(from.x, to.x) - width,
    y: Math.min(from.y, to.y) - height,
    width: Math.abs(to.x - from.x) + 2 * width,
    height: Math.abs(to.y - from.y) + 2 * height,
  };
}

function meet(one: Box, other: Box): boolean {
  return (
    one.x < other.x + other.width &&
    other.x < one.x + one.width &&
    one.y < other.y + other.height &&
    other.y < one.y + one.height
  );
}

function onlyIn(reach: Box, { inTheWay, underneath }: Around): Around {
  return {
    inTheWay: inTheWay.filter((area) => meet(reach, area)),
    underneath: underneath.filter(({ area }) => meet(reach, area)),
  };
}

function middlesOn(piece: Piece, size: WordsSize): Omit<Place, 'order'>[] {
  const { from, to, long, isLevel, toMiddle } = piece;
  const { width, height, rows, look } = size;

  return stepsAlong(piece, size).map(({ along, above }) => ({
    area: {
      x: from.x + ((to.x - from.x) * along) / long - width / 2,
      y: from.y + ((to.y - from.y) * along) / long - above - height / 2,
      width,
      height,
    },
    look,
    cost:
      Math.abs(toMiddle - along) * COST.fromMiddle +
      (isLevel ? 0 : COST.notLevel) +
      (rows - 1) * COST.furtherRow +
      (look.isSmall === true ? COST.small : 0) +
      (above === 0 ? 0 : COST.aboveLine),
  }));
}

function bendsOfSlanted({ from, to, isLevel }: Piece): Box[] {
  const clear = { width: APART_FROM_BEND, height: APART_FROM_BEND };

  return isLevel || from.x === to.x
    ? []
    : [from, to].map((bend) => areaAround([bend, bend], clear));
}

function spotsOf({ points }: LitLine, sizes: readonly WordsSize[], around: Around): Spot[] {
  const pieces = piecesOf(points);

  return sizes
    .flatMap((size) => pieces.map((piece) => ({ size, piece })))
    .flatMap(({ size, piece }) => {
      const reach = { width: size.width, height: size.height + ABOVE_LINE };
      const near = onlyIn(areaAround([piece.from, piece.to], reach), {
        ...around,
        inTheWay: [...around.inTheWay, ...bendsOfSlanted(piece)],
      });
      const asides = piece.isLevel ? [0] : asidesFor(size.width);

      return middlesOn(piece, size).map((middle) => ({ middle, asides, around: near }));
    })
    .map((spot, order) => ({ ...spot, middle: { ...spot.middle, order } }))
    .sort(({ middle: one }, { middle: other }) => one.cost - other.cost || one.order - other.order);
}

function isBetter({ cost, order }: Place, than: Place | undefined): boolean {
  return than === undefined || cost < than.cost || (cost === than.cost && order < than.order);
}

function betterOf(place: Place, { inTheWay, underneath }: Around, best?: Place): Place | undefined {
  if (inTheWay.some((area) => meet(place.area, area))) {
    return best;
  }

  const costUnderneath = sumOf(
    underneath.map((line) => (meet(place.area, line.area) ? line.cost : 0)),
  );
  const whole = { ...place, cost: place.cost + costUnderneath };

  return isBetter(whole, best) ? whole : best;
}

function searchSpot({ best: before, placesLeft: placesBefore }: Search, spot: Spot): Search {
  const { area, cost } = spot.middle;
  const reach = { ...area, x: area.x - area.width / 2, width: 2 * area.width };
  const near = onlyIn(reach, spot.around);
  let [best, placesLeft] = [before, placesBefore];

  for (const aside of spot.asides) {
    const place = {
      ...spot.middle,
      area: { ...area, x: area.x + aside },
      cost: cost + Math.abs(aside) * COST.aside,
    };

    if (placesLeft === 0 || !isBetter(place, best)) {
      break;
    }

    placesLeft -= 1;
    best = betterOf(place, near, best);
  }

  return { best, placesLeft };
}

function areasOf({ points }: Pick<DrawnLine, 'points'>): Box[] {
  return piecesOf(points).map(({ from, to }) =>
    areaAround([from, to], { width: BESIDE_LINE, height: BESIDE_LINE }),
  );
}

function numbersOf({ boxes, points }: LitLine): number[] {
  return [
    Math.min(...boxes),
    Math.max(...boxes),
    points.length,
    ...points.flatMap(({ x, y }) => [x, y]),
  ];
}

function byBoxesThenPoints(one: LitLine, other: LitLine): number {
  const others = numbersOf(other);

  return (
    numbersOf(one)
      .map((number, index) => number - (others[index] ?? 0))
      .find((difference) => difference !== 0) ?? 0
  );
}

/**
 * For each lit line, in the order they are given. Undefined where the words find no place,
 * and for a line that comes after so many places were tried for the others.
 */
export function wordsOnLines({
  lit,
  others,
  boxes,
  buttons = [],
  limit = MOST_PLACES,
}: LinesOnMap): (PlacedWords | undefined)[] {
  const placed = new Map<LitLine, PlacedWords>();
  const underneath = others.flatMap((line) =>
    areasOf(line).map((area) => ({
      area,
      cost: line.isFurther ? COST.onFurtherLine : COST.onFaintLine,
    })),
  );
  const inOrder = [...lit].sort(byBoxesThenPoints);
  const tries = TRIES.flatMap((sizesOf) => inOrder.map((line) => ({ line, sizesOf })));
  let placesLeft = limit;

  for (const { line, sizesOf } of tries) {
    if (placesLeft === 0) {
      break;
    }

    if (placed.has(line)) {
      continue;
    }

    const parts = usesInWords(line);
    const otherLines = lit.filter((each) => each !== line).flatMap(areasOf);
    const around = {
      inTheWay: [...boxes, ...buttons, ...placed.values(), ...otherLines],
      underneath,
    };
    const search = spotsOf(line, sizesOf(parts), around).reduce<Search>(
      (before, spot) =>
        before.placesLeft > 0 && isBetter(spot.middle, before.best)
          ? searchSpot(before, spot)
          : before,
      { best: undefined, placesLeft },
    );

    if (search.best !== undefined) {
      const { area, look } = search.best;

      placed.set(line, { ...area, ...look, parts });
    }

    placesLeft = search.placesLeft;
  }

  return lit.map((line) => placed.get(line));
}

/** How long a straight line has to be, so that the words of any pick have a place on it whole. */
export function roomForWordsOf({ toFirst, toSecond }: LineLinks): number {
  const ends = [toFirst, toSecond].flatMap((links) => [
    new Set(links.map(({ from }) => from)),
    new Set(links.map(({ to }) => to)),
  ]);
  const most = Math.max(...ends.map(({ size }) => size));
  const isBothWays = toFirst.length > 0 && toSecond.length > 0;
  const parts = usesInWords({ ins: most, outs: isBothWays ? most : 0 });
  const sizes = isBothWays ? wholeSizes(parts, TEXT.label) : [brokenSize(parts, TEXT.label)];

  return Math.min(...sizes.map(({ width }) => width)) + 2 * APART_FROM_END;
}
