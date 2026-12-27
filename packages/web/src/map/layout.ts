import type { MapLink, MapNode, StoryTree } from '../model/story-tree.js';
import { SPACE } from '../ui/values.js';
import { TITLE_LINE_HEIGHT } from './box-text.js';
import type { Size } from './card-text.js';

export interface Box extends Size {
  x: number;
  y: number;
}

/** Counts from the corner of the box it is in, as the links of a story do. */
export interface PlacedCard extends Box {
  node: MapNode;
}

/** Both as the `d` of an SVG path. */
export interface Drawing {
  line: string;
  head: string;
}

export interface Curve extends Drawing {
  /** The point halfway. */
  middle: Pick<Box, 'x' | 'y'>;
}

export interface PlacedLink extends MapLink, Drawing {}

/** With a story or a folder in it. */
export interface PlacedBox extends Box {
  isOpen: boolean;
  /** Empty for a closed box. */
  cards: PlacedCard[];
}

export interface PlacedStory extends PlacedBox {
  tree: StoryTree;
  /** The links of the reading order. */
  steps: PlacedLink[];
  others: PlacedLink[];
}

export interface MapLayout extends Size {
  stories: PlacedStory[];
}

export interface MapSizes {
  isOpen: (storyNumber: number) => boolean;
  ofCard: (node: MapNode) => Size;
  ofClosed: (tree: StoryTree) => Size;
}

type SizedStory = Omit<PlacedStory, 'x' | 'y'>;

const COLUMN_GAP = 64;
const ROW_GAP = SPACE.apart;

/** The room for its title, above the cards of an open story. */
export const BOX_TOP = SPACE.inside + TITLE_LINE_HEIGHT + SPACE.part;

const BOX_EDGE = SPACE.part;
const CLOSED_IN_A_ROW = 3;
const BOX_GAP = SPACE.part;
const BEND = 8;
const LEAN = 72;
const LOOP = 40;
const LOOP_BACK = 20;
const HEAD_LENGTH = 8;
const OTHERS_LOWER_BY = 10;

/** How much of its sag a cubic curve has halfway. */
const CURVE_AT_MIDDLE = 0.75;

/** Below `top` in their box. */
export function placeCards(
  nodes: readonly MapNode[],
  sizeOf: MapSizes['ofCard'],
  top = BOX_TOP,
): PlacedCard[] {
  const cards = nodes.map((node) => ({ node, ...sizeOf(node) }));
  const columnWidth = Math.max(0, ...cards.map(({ width }) => width)) + COLUMN_GAP;
  const rowHeights: number[] = [];

  for (const { node, height } of cards) {
    rowHeights[node.row] = Math.max(rowHeights[node.row] ?? 0, height);
  }

  const middles: number[] = [];
  let rowTop = top;

  for (const height of rowHeights) {
    middles.push(rowTop + height / 2);
    rowTop += height + ROW_GAP;
  }

  return cards.map((card) => ({
    ...card,
    x: BOX_EDGE + card.node.column * columnWidth,
    y: (middles[card.node.row] ?? 0) - card.height / 2,
  }));
}

function middleOf({ y, height }: Box): number {
  return y + height / 2;
}

const Direction = { right: 1, left: -1 } as const;

type Direction = (typeof Direction)[keyof typeof Direction];

interface End extends Pick<Box, 'x' | 'y'> {
  way: Direction;
}

function headAt({ x, y, way }: End): string {
  return `M${String(x)} ${String(y)}l${String(-9 * way)} -5v10z`;
}

function startOf(box: Box, way: Direction): End {
  return { x: way === Direction.right ? box.x + box.width : box.x, y: middleOf(box), way };
}

function endOf(box: Box, way: Direction): End {
  return { x: way === Direction.right ? box.x : box.x + box.width, y: middleOf(box), way };
}

function pathOf(...parts: readonly (string | number)[]): string {
  return parts.join(' ').replace(/ ?([A-Z]) ?/gu, '$1');
}

export function drawStep(from: Box, to: Box): Drawing {
  const [x1, y1, x2, y2] = [from.x + from.width, middleOf(from), to.x, middleOf(to)];
  const turn = x1 + COLUMN_GAP / 2;
  const down = [
    ...['H', turn - BEND, 'Q', turn, y1, turn, y1 + BEND],
    ...['V', y2 - BEND, 'Q', turn, y2, turn + BEND, y2],
  ];

  return {
    line: pathOf('M', x1, y1, ...(y1 === y2 ? [] : down), 'H', x2 - HEAD_LENGTH),
    head: headAt(endOf(to, Direction.right)),
  };
}

interface Shape {
  lean: number;
  /** How far below both ends it is pulled. */
  sag: number;
}

function drawCurve(start: End, end: End, { lean, sag }: Shape): Curve {
  const tip = end.x - end.way * HEAD_LENGTH;
  const [leanOut, leanIn] = [start.way * lean, end.way * lean];

  return {
    line: pathOf(
      ...['M', start.x, start.y, 'C', start.x + leanOut, start.y + sag],
      ...[tip - leanIn, end.y + sag, tip, end.y],
    ),
    head: headAt(end),
    middle: {
      x: (start.x + tip + (leanOut - leanIn) * CURVE_AT_MIDDLE) / 2,
      y: (start.y + end.y) / 2 + sag * CURVE_AT_MIDDLE,
    },
  };
}

/** Below what is between two boxes at the same height. */
function sagBetween(from: Box, to: Box): number {
  return middleOf(from) === middleOf(to) ? from.height : 0;
}

/** Straight to a box next to it, and below what is between them to one further on. */
function drawAlong(from: Box, to: Box, way: Direction): Curve {
  const [start, end] = [startOf(from, way), endOf(to, way)];
  const room = (end.x - start.x) * way;
  const isFar = room < 0 || room >= 2 * LEAN;

  return drawCurve(
    start,
    end,
    isFar ? { lean: LEAN, sag: sagBetween(from, to) } : { lean: room / 2, sag: 0 },
  );
}

/** Leaves the middle of a card to the lines of the reading order. */
function lower(box: Box): Box {
  return { ...box, y: box.y + OTHERS_LOWER_BY };
}

export function drawOther(from: Box, to: Box): Drawing {
  const [start, end] = [lower(from), lower(to)];
  const { line, head } = drawCurve(startOf(start, Direction.right), endOf(end, Direction.right), {
    lean: LEAN,
    sag: sagBetween(start, end),
  });

  return { line, head };
}

/** Between any two cards or closed boxes on the map by story. */
export function drawAcross(from: Box, to: Box): Curve {
  return drawAlong(lower(from), lower(to), Direction.right);
}

/**
 * The same on the map by folder: between the sides that face each other, or along the left of two boxes above each other. To the
 * left it is lower, and up it is nearer, so that the ways there and back don't share a line.
 */
export function drawFacing(from: Box, to: Box): Curve {
  if (to.x >= from.x + from.width) {
    return drawAlong(from, to, Direction.right);
  }

  if (to.x + to.width <= from.x) {
    return drawAlong(lower(from), lower(to), Direction.left);
  }

  const isUp = to.y < from.y;
  const [start, end] = isUp ? [lower(from), lower(to)] : [from, to];

  return drawCurve(startOf(start, Direction.left), endOf(end, Direction.right), {
    lean: isUp ? LOOP_BACK : LOOP,
    sag: 0,
  });
}

function placeLinks(
  links: readonly MapLink[],
  cards: ReadonlyMap<MapNode, Box>,
  draw: (from: Box, to: Box) => Drawing,
): PlacedLink[] {
  return links.flatMap((link) => {
    const from = cards.get(link.from);
    const to = cards.get(link.to);

    return from === undefined || to === undefined ? [] : [{ ...link, ...draw(from, to) }];
  });
}

/** Of an open box, which is never narrower than when it is closed. */
export function sizeAround(cards: readonly PlacedCard[], closedWidth: number): Size {
  return {
    width: Math.max(closedWidth, ...cards.map(({ x, width }) => x + width + BOX_EDGE)),
    height: Math.max(...cards.map(({ y, height }) => y + height + BOX_EDGE)),
  };
}

function openStory(tree: StoryTree, sizes: MapSizes): SizedStory {
  const cards = placeCards(tree.nodes, sizes.ofCard);
  const cardOf = new Map(cards.map((card) => [card.node, card]));
  const steps = tree.nodes.flatMap((node) =>
    node.from === undefined ? [] : [{ from: node.from, to: node, isOldUse: node.isOldUse }],
  );

  return {
    tree,
    isOpen: true,
    ...sizeAround(cards, sizes.ofClosed(tree).width),
    cards,
    steps: placeLinks(steps, cardOf, drawStep),
    others: placeLinks(tree.others, cardOf, drawOther),
  };
}

function closedStory(tree: StoryTree, { ofClosed }: MapSizes): SizedStory {
  return { tree, isOpen: false, ...ofClosed(tree), cards: [], steps: [], others: [] };
}

function rowsOf(stories: readonly SizedStory[]): SizedStory[][] {
  const rows: SizedStory[][] = [];

  for (const story of stories) {
    const row = rows.at(-1) ?? [];
    const hasRoom = row.length < CLOSED_IN_A_ROW && row.at(-1)?.isOpen === false;

    if (hasRoom && !story.isOpen) {
      row.push(story);
    } else {
      rows.push([story]);
    }
  }

  return rows;
}

interface PlacedBoxes<T> extends Size {
  boxes: (T & Pick<Box, 'x' | 'y'>)[];
}

/** As many boxes next to each other as `width` has room for, with `gap` between them, and at least one. */
export function fillRows<T extends Size>(
  boxes: readonly T[],
  { width, gap }: { width: number; gap: number },
): T[][] {
  const rows: T[][] = [];
  let left = 0;

  for (const box of boxes) {
    const row = rows.at(-1);

    if (row !== undefined && left + box.width <= width) {
      row.push(box);
    } else {
      rows.push([box]);
      left = 0;
    }

    left += box.width + gap;
  }

  return rows;
}

/** With `gap` between two boxes in a row, and between two rows. */
export function placeRows<T extends Size>(
  rows: readonly (readonly T[])[],
  gap: number,
): PlacedBoxes<T> {
  const boxes: PlacedBoxes<T>['boxes'] = [];
  let top = 0;

  for (const row of rows) {
    let left = 0;

    for (const box of row) {
      boxes.push({ ...box, x: left, y: top });
      left += box.width + gap;
    }

    top += Math.max(...row.map(({ height }) => height)) + gap;
  }

  return {
    boxes,
    width: Math.max(0, ...boxes.map(({ x, width }) => x + width)),
    height: Math.max(0, top - gap),
  };
}

export function layoutOf(trees: readonly StoryTree[], sizes: MapSizes): MapLayout {
  const sized = trees.map((tree) =>
    sizes.isOpen(tree.story.number) ? openStory(tree, sizes) : closedStory(tree, sizes),
  );
  const { boxes: stories, ...size } = placeRows(rowsOf(sized), BOX_GAP);

  return { stories, ...size };
}
