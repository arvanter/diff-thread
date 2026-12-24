import { codeKey } from '../model/code-refs.js';
import { lookupBy, uniqueBy } from '../model/collections.js';
import { connectionKey, type Connection } from '../model/connections.js';
import type { CodePath } from '../model/paths.js';
import { MapNodeKind, type MapNode, type StoryTree } from '../model/story-tree.js';
import { drawAcross, drawOther, drawStep, type MapLayout, type PlacedLink } from './layout.js';
import {
  PathLineKind,
  between,
  drawnOnce,
  waysThrough,
  type PathLine,
  type Stop,
  type StopsOf,
} from './path-ways.js';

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

interface PlacedNode extends Stop {
  node: MapNode;
}

function cardNodes({ nodes }: StoryTree): MapNode[] {
  return nodes.filter(({ kind }) => kind !== MapNodeKind.tag);
}

function cardsOn({ stories }: MapLayout): PlacedNode[] {
  return stories.flatMap(({ x, y, tree, cards }) =>
    cards.map(({ node, ...card }) => ({
      id: node.id,
      boxId: String(tree.story.number),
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
      const id = String(box.tree.story.number);

      return uniqueBy(cardNodes(box.tree), ({ code }) => codeKey(code)).map(({ code }) => ({
        code,
        stop: { id, boxId: id, box },
      }));
    });
  const closedWith = lookupBy(closed, ({ code }) => codeKey(code));

  return (code) => {
    const open = cardsOf(codeKey(code));

    return open.length > 0 ? open : closedWith(codeKey(code)).map(({ stop }) => stop);
  };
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
      ...drawnOnce([...fromTags, ...direct, ...waysThrough(path.links, stopsOf)], drawAcross),
    ],
  };
}
