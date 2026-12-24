import { codeKey, type CodeRef } from '../model/code-refs.js';
import { lookupBy } from '../model/collections.js';
import type { Folder, FolderCard } from '../model/folders.js';
import type { CodePath } from '../model/paths.js';
import type { MapNode } from '../model/story-tree.js';
import type { FolderLayout } from './folder-layout.js';
import { drawFacing, type PlacedLink } from './layout.js';
import type { PathOnMap } from './path-on-map.js';
import {
  PathLineKind,
  drawnOnce,
  waysThrough,
  type PathLine,
  type Stop,
  type Way,
} from './path-ways.js';

/** A line of the path between two cards. */
export interface CardLink extends PlacedLink {
  /** The number of the story whose card the first one is. */
  story: number;
}

export interface PathOnFolders extends Pick<PathOnMap, 'cards' | 'withoutCard' | 'lines'> {
  /** The cards of a folder, also a closed one, whose code is on it. */
  nodesOnIt: (folder: Folder) => readonly MapNode[];
  /** How many changed pieces of a folder are on it. */
  piecesIn: ReadonlyMap<Folder, number>;
  /** The closed folders with code that is on it, changed or not. */
  closedFolders: ReadonlySet<Folder>;
  /** The lines between two closed folders. They go behind the boxes, whose texts they would cross. */
  behind: ReadonlySet<PathLine>;
  /** Each stands for one link, and can be opened. */
  cardLinks: CardLink[];
}

interface FolderStop extends Stop {
  folder: Folder;
  isOpen: boolean;
  card: FolderCard;
}

type StopOf = (code: CodeRef) => FolderStop | undefined;

/** Each card, or its box when that is closed. */
function stopsOn({ folders }: FolderLayout): Map<ReturnType<typeof codeKey>, FolderStop> {
  return new Map(
    folders.flatMap(({ folder, isOpen, cards, ...box }) => {
      const boxOf = new Map(cards.map(({ node, ...card }) => [node, card]));

      return folder.cards.map((card): [ReturnType<typeof codeKey>, FolderStop] => {
        const { node } = card;
        const placed = boxOf.get(node);

        return [
          codeKey(node.code),
          {
            id: placed === undefined ? folder.id : node.id,
            boxId: folder.id,
            box:
              placed === undefined ? box : { ...placed, x: box.x + placed.x, y: box.y + placed.y },
            folder,
            isOpen,
            card,
          },
        ];
      });
    }),
  );
}

/** The counted lines between two closed folders with a link of the path. */
function countedLines({ folders, lines }: FolderLayout, { links }: CodePath): PathLine[] {
  const closed = new Set(folders.filter(({ isOpen }) => !isOpen).map(({ folder }) => folder));
  const isOnIt = new Set(links);

  return lines
    .filter(({ use }) => closed.has(use.from) && closed.has(use.to))
    .flatMap(({ use, line, head }) => {
      const followed = use.links.filter((link) => isOnIt.has(link));

      return followed.length === 0
        ? []
        : [
            {
              kind: PathLineKind.link,
              isOldUse: followed.every(({ isOldUse }) => isOldUse),
              line,
              head,
            },
          ];
    });
}

const isBetweenClosed = ({ from, to }: Way): boolean =>
  from.id === from.boxId && to.id === to.boxId;

function countBy(folders: readonly Folder[]): Map<Folder, number> {
  const counts = new Map<Folder, number>();

  for (const folder of folders) {
    counts.set(folder, (counts.get(folder) ?? 0) + 1);
  }

  return counts;
}

function cardLinksOn({ links }: CodePath, stopOf: StopOf): CardLink[] {
  return links.flatMap(({ from, to, isOldUse }) => {
    const [start, end] = [stopOf(from), stopOf(to)];

    return start?.isOpen === true && end?.isOpen === true
      ? [
          {
            from: start.card.node,
            to: end.card.node,
            isOldUse,
            story: start.card.story,
            ...drawFacing(start.box, end.box),
          },
        ]
      : [];
  });
}

export function pathOnFolders(layout: FolderLayout, path: CodePath): PathOnFolders {
  const stops = stopsOn(layout);
  const stopOf: StopOf = (code) => stops.get(codeKey(code));
  const onIt = path.codes.flatMap((code) => stopOf(code) ?? []);
  const direct = path.links.flatMap(({ from, to, isOldUse }) => {
    const [start, end] = [stopOf(from), stopOf(to)];

    return start === undefined || end === undefined || !(start.isOpen || end.isOpen)
      ? []
      : [{ from: start, to: end, kind: PathLineKind.link, isOldUse }];
  });
  const through = waysThrough(path.links, (code) =>
    [stopOf(code)].filter((stop) => stop !== undefined),
  );

  const behind = [
    ...countedLines(layout, path),
    ...drawnOnce(through.filter(isBetweenClosed), drawFacing),
  ];
  const inFront = [...direct, ...through.filter((way) => !isBetweenClosed(way))];
  const stopsIn = lookupBy(onIt, ({ folder }) => folder);

  return {
    nodesOnIt: (folder) => stopsIn(folder).map(({ card }) => card.node),
    cards: new Set(onIt.filter(({ isOpen }) => isOpen).map(({ id }) => id)),
    piecesIn: countBy(
      onIt.filter(({ card }) => card.node.code.piece !== undefined).map(({ folder }) => folder),
    ),
    closedFolders: new Set(onIt.filter(({ isOpen }) => !isOpen).map(({ folder }) => folder)),
    withoutCard: path.codes.length - onIt.length,
    lines: [...behind, ...drawnOnce(inFront, drawFacing)],
    behind: new Set(behind),
    cardLinks: cardLinksOn(path, stopOf),
  };
}
