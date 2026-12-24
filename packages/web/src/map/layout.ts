import type { MapLink, MapNode, StoryTree } from '../model/story-tree.js';
import type { Size } from './card-text.js';

export interface Box extends Size {
  x: number;
  y: number;
}

/** Counts from the corner of its story's box, as links do. */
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

export interface PlacedStory extends Box {
  tree: StoryTree;
  isOpen: boolean;
  /** Empty for a closed story, like its links. */
  cards: PlacedCard[];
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
const ROW_GAP = 16;

/** The room for its title, above the cards of an open story. */
export const BOX_TOP = 56;

const BOX_EDGE = 24;
const CLOSED_IN_A_ROW = 3;
const STORY_GAP = 20;
const BEND = 8;
const LEAN = 72;
const HEAD_LENGTH = 8;
const OTHERS_LOWER_BY = 10;

/** How much of its sag a cubic curve has halfway. */
const CURVE_AT_MIDDLE = 0.75;

function placeCards(nodes: readonly MapNode[], sizeOf: MapSizes['ofCard']): PlacedCard[] {
  const cards = nodes.map((node) => ({ node, ...sizeOf(node) }));
  const columnWidth = Math.max(0, ...cards.map(({ width }) => width)) + COLUMN_GAP;
  const rowHeights: number[] = [];

  for (const { node, height } of cards) {
    rowHeights[node.row] = Math.max(rowHeights[node.row] ?? 0, height);
  }

  const middles: number[] = [];
  let top = BOX_TOP;

  for (const height of rowHeights) {
    middles.push(top + height / 2);
    top += height + ROW_GAP;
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

function headAt(x: number, y: number): string {
  return `M${String(x)} ${String(y)}l-9 -5v10z`;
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
    head: headAt(x2, y2),
  };
}

interface Shape {
  lean: number;
  /** Whether it goes below what is between two boxes at the same height. */
  isLow: boolean;
}

function drawCurve(from: Box, to: Box, { lean, isLow }: Shape): Curve {
  const [x1, y1] = [from.x + from.width, middleOf(from) + OTHERS_LOWER_BY];
  const [x2, y2] = [to.x, middleOf(to) + OTHERS_LOWER_BY];
  const sag = isLow && y1 === y2 ? from.height : 0;
  const end = x2 - HEAD_LENGTH;

  return {
    line: pathOf('M', x1, y1, 'C', x1 + lean, y1 + sag, end - lean, y2 + sag, end, y2),
    head: headAt(x2, y2),
    middle: { x: (x1 + end) / 2, y: (y1 + y2) / 2 + sag * CURVE_AT_MIDDLE },
  };
}

export function drawOther(from: Box, to: Box): Drawing {
  const { line, head } = drawCurve(from, to, { lean: LEAN, isLow: true });

  return { line, head };
}

/** Between any two boxes on the map: straight to one next to the other, and below what is between them. */
export function drawAcross(from: Box, to: Box): Curve {
  const room = to.x - from.x - from.width;
  const isFar = room < 0 || room >= 2 * LEAN;

  return drawCurve(from, to, { lean: isFar ? LEAN : room / 2, isLow: isFar });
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

function openStory(tree: StoryTree, sizes: MapSizes): SizedStory {
  const cards = placeCards(tree.nodes, sizes.ofCard);
  const cardOf = new Map(cards.map((card) => [card.node, card]));
  const steps = tree.nodes.flatMap((node) =>
    node.from === undefined ? [] : [{ from: node.from, to: node, isOldUse: node.isOldUse }],
  );

  return {
    tree,
    isOpen: true,
    width: Math.max(
      sizes.ofClosed(tree).width,
      ...cards.map(({ x, width }) => x + width + BOX_EDGE),
    ),
    height: Math.max(...cards.map(({ y, height }) => y + height + BOX_EDGE)),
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

export function layoutOf(trees: readonly StoryTree[], sizes: MapSizes): MapLayout {
  const sized = trees.map((tree) =>
    sizes.isOpen(tree.story.number) ? openStory(tree, sizes) : closedStory(tree, sizes),
  );
  const stories: PlacedStory[] = [];
  let top = 0;

  for (const row of rowsOf(sized)) {
    let left = 0;

    for (const story of row) {
      stories.push({ ...story, x: left, y: top });
      left += story.width + STORY_GAP;
    }

    top += Math.max(...row.map(({ height }) => height)) + STORY_GAP;
  }

  return {
    stories,
    width: Math.max(0, ...stories.map(({ x, width }) => x + width)),
    height: Math.max(0, top - STORY_GAP),
  };
}
