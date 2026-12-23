import { codeKey, type CodeRef } from '../model/code-refs.js';
import { lookupBy, uniqueBy } from '../model/collections.js';
import { connectionKey, type Connection } from '../model/connections.js';
import type { CodePath } from '../model/paths.js';
import { MapNodeKind, type MapNode, type StoryTree } from '../model/story-tree.js';
import {
  drawAcross,
  drawOther,
  drawStep,
  type Box,
  type Curve,
  type Drawing,
  type MapLayout,
  type PlacedLink,
} from './layout.js';

export const PathLineKind = {
  link: 'link',
  /** From a tag to the card it stands for. */
  sameCode: 'same-code',
  /** Through code that has no card. */
  through: 'through',
} as const;

export type PathLineKind = (typeof PathLineKind)[keyof typeof PathLineKind];

export interface PathLine extends Drawing {
  kind: PathLineKind;
  isOldUse: boolean;
  /** The point halfway, for a line through code without a card. */
  middle?: Curve['middle'];
}

export interface PathOnMap {
  /** The ids of its cards and tags in open stories. */
  cards: ReadonlySet<string>;
  /** How many changed pieces of a story are on it, by the number of the story. */
  piecesIn: ReadonlyMap<number, number>;
  /** The numbers of the closed stories with code that is on it, changed or not. */
  closedStories: ReadonlySet<number>;
  /** How many pieces of its code have no card, in no story. */
  withoutCard: number;
  /** They count from the corner of the map. */
  lines: PathLine[];
}

/** Where a line can start or end: a card, or the box of a closed story. */
interface Stop {
  id: string;
  story: number;
  box: Box;
}

interface PlacedNode extends Stop {
  node: MapNode;
}

interface Way {
  from: Stop;
  to: Stop;
  kind: PathLineKind;
  isOldUse: boolean;
}

type StopsOf = (code: CodeRef) => readonly Stop[];

function cardNodes({ nodes }: StoryTree): MapNode[] {
  return nodes.filter(({ kind }) => kind !== MapNodeKind.tag);
}

function cardsOn({ stories }: MapLayout): PlacedNode[] {
  return stories.flatMap(({ x, y, tree, cards }) =>
    cards.map(({ node, ...card }) => ({
      id: node.id,
      story: tree.story.number,
      box: { ...card, x: x + card.x, y: y + card.y },
      node,
    })),
  );
}

/** The cards for code; only when it has none in an open story, the closed stories that have one. */
function stopsOn({ stories }: MapLayout, cards: readonly PlacedNode[]): StopsOf {
  const cardsOf = lookupBy(
    cards.filter(({ node }) => node.kind !== MapNodeKind.tag),
    ({ node }) => codeKey(node.code),
  );
  const closed = stories
    .filter(({ isOpen }) => !isOpen)
    .flatMap((box) => {
      const { number } = box.tree.story;

      return uniqueBy(cardNodes(box.tree), ({ code }) => codeKey(code)).map(({ code }) => ({
        code,
        stop: { id: String(number), story: number, box },
      }));
    });
  const closedWith = lookupBy(closed, ({ code }) => codeKey(code));

  return (code) => {
    const open = cardsOf(codeKey(code));

    return open.length > 0 ? open : closedWith(codeKey(code)).map(({ stop }) => stop);
  };
}

/** Of the stops for two pieces of code, two in one story if there are, or else the first of each. */
function between(from: readonly Stop[], to: readonly Stop[]): Pick<Way, 'from' | 'to'>[] {
  const pairs = from.flatMap((start) => to.map((end) => ({ from: start, to: end })));
  const pair = pairs.find((found) => found.from.story === found.to.story) ?? pairs[0];

  return pair === undefined || pair.from.id === pair.to.id ? [] : [pair];
}

interface DrawnLinks {
  lines: (PathLine & { to: MapNode })[];
  drawn: ReadonlySet<Connection>;
}

/** The lines that the stories have on the path already, also the other links while they are off. */
function linesInStories(
  { stories }: MapLayout,
  cards: readonly PlacedNode[],
  { links }: CodePath,
): DrawnLinks {
  const boxOf = new Map(cards.map(({ node, box }) => [node, box]));
  const linkOf = lookupBy(links, connectionKey);

  /** The arrow of a template that components share goes against the use, which has no place. */
  const linkUnder = ({ from, to }: PlacedLink): Connection | undefined =>
    linkOf(connectionKey({ from: from.code, to: to.code }))[0] ??
    linkOf(connectionKey({ from: to.code, to: from.code })).find(
      ({ places }) => places.length === 0,
    );

  const drawn = new Set<Connection>();
  const lines = stories.flatMap(({ steps, others }) =>
    [steps, others].flatMap((placed, index) =>
      placed.flatMap((found) => {
        const link = linkUnder(found);
        const [from, to] = [boxOf.get(found.from), boxOf.get(found.to)];

        if (link === undefined || from === undefined || to === undefined) {
          return [];
        }

        drawn.add(link);

        return [
          {
            kind: PathLineKind.link,
            isOldUse: link.isOldUse,
            to: found.to,
            ...(index === 0 ? drawStep : drawOther)(from, to),
          },
        ];
      }),
    ),
  );

  return { lines, drawn };
}

type LinksFrom = (key: ReturnType<typeof codeKey>) => readonly Connection[];

/** The code with a stop that a link leads to through code without one. */
function reachedPast(link: Connection, linksFrom: LinksFrom, stopsOf: StopsOf): CodeRef[] {
  const passed = [link.to];
  const seen = new Set(passed.map(codeKey));
  const reached: CodeRef[] = [];

  for (const code of passed) {
    for (const { to } of linksFrom(codeKey(code))) {
      if (stopsOf(to).length > 0) {
        reached.push(to);
      } else if (!seen.has(codeKey(to))) {
        seen.add(codeKey(to));
        passed.push(to);
      }
    }
  }

  return uniqueBy(reached, codeKey);
}

function waysThrough(links: readonly Connection[], stopsOf: StopsOf): Way[] {
  const linksFrom = lookupBy(links, ({ from }) => codeKey(from));
  const newLinksFrom = lookupBy(links, ({ from, isOldUse }) =>
    isOldUse ? undefined : codeKey(from),
  );

  const waysPast = (link: Connection): Way[] => {
    const inNewCode = new Set(
      link.isOldUse ? [] : reachedPast(link, newLinksFrom, stopsOf).map(codeKey),
    );

    return reachedPast(link, linksFrom, stopsOf).flatMap((code) => {
      const isOldUse = !inNewCode.has(codeKey(code));
      const ends = between(stopsOf(link.from), stopsOf(code));

      return ends.map((pair) => ({ ...pair, kind: PathLineKind.through, isOldUse }));
    });
  };

  return links
    .filter(({ from, to }) => stopsOf(from).length > 0 && stopsOf(to).length === 0)
    .flatMap(waysPast);
}

function drawn({ from, to, kind, isOldUse }: Way): PathLine {
  const { line, head, middle } = drawAcross(from.box, to.box);

  return {
    kind,
    isOldUse,
    line,
    head,
    ...(kind === PathLineKind.through ? { middle } : {}),
  };
}

/** Each two stops once for each kind of line, as an old use when all of them are. */
function drawnOnce(ways: readonly Way[]): PathLine[] {
  const keyOf = ({ from, to, kind }: Way): string => `${kind} ${from.id} ${to.id}`;
  const waysWith = lookupBy(ways, keyOf);

  return uniqueBy(ways, keyOf).map((way) =>
    drawn({ ...way, isOldUse: waysWith(keyOf(way)).every(({ isOldUse }) => isOldUse) }),
  );
}

export function pathOnMap(layout: MapLayout, path: CodePath): PathOnMap {
  const cards = cardsOn(layout);
  const stopsOf = stopsOn(layout, cards);
  const inStories = linesInStories(layout, cards, path);
  const isOnIt = new Set(path.codes.map(codeKey));
  const reached = new Set(inStories.lines.map(({ to }) => to));
  const isLit = (node: MapNode): boolean =>
    node.kind === MapNodeKind.tag ? reached.has(node) : isOnIt.has(codeKey(node.code));
  const lit = cards.filter(({ node }) => isLit(node));
  const fromTags = lit
    .filter(({ node }) => node.kind === MapNodeKind.tag)
    .flatMap((tag) =>
      between([tag], stopsOf(tag.node.code)).map((ends) => ({
        ...ends,
        kind: PathLineKind.sameCode,
        isOldUse: false,
      })),
    );
  const direct = path.links
    .filter((link) => !inStories.drawn.has(link))
    .flatMap(({ from, to, isOldUse }) =>
      between(stopsOf(from), stopsOf(to)).map((ends) => ({
        ...ends,
        kind: PathLineKind.link,
        isOldUse,
      })),
    );
  const pieces = path.codes.flatMap(({ piece }) => piece ?? []);
  const piecesOf = lookupBy(pieces, ({ storyNumber }) => storyNumber);

  return {
    cards: new Set(lit.map(({ id }) => id)),
    piecesIn: new Map(
      uniqueBy(pieces, ({ storyNumber }) => storyNumber).map(({ storyNumber }) => [
        storyNumber,
        piecesOf(storyNumber).length,
      ]),
    ),
    closedStories: new Set(
      layout.stories
        .filter(({ isOpen, tree }) => !isOpen && cardNodes(tree).some(isLit))
        .map(({ tree }) => tree.story.number),
    ),
    withoutCard: path.codes.filter((code) => stopsOf(code).length === 0).length,
    lines: [
      ...inStories.lines.map(({ to: _to, ...line }) => line),
      ...drawnOnce([...fromTags, ...direct, ...waysThrough(path.links, stopsOf)]),
    ],
  };
}
