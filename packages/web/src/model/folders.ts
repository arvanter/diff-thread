import type { FactKind } from '@diffthread/core/types';
import { sumLines, type ChangedLines } from './changed-lines.js';
import { codeKey, isRemoved, type CodeRef } from './code-refs.js';
import { compareTexts, lookupBy, uniqueBy } from './collections.js';
import type { Connection } from './connections.js';
import { WARNING_KINDS, type FactGroup } from './facts.js';
import { countWithFact, mapFacts, type MapFact } from './map-facts.js';
import type { Piece } from './stories.js';
import { MapNodeKind, type MapNode, type StoryTree } from './story-tree.js';

export interface FolderCard {
  node: MapNode;
  /** The number of the story whose card for the code this is; the first one that has one. */
  story: number;
  /** The ids of the cards for the code in all stories. */
  ids: string[];
}

export interface FolderWarning {
  kind: FactKind;
  /** How many of the folder's cards have it. */
  cards: number;
}

/** All the ways in which code in one folder uses code in another, between code that has a card. */
export interface FolderUse {
  from: Folder;
  to: Folder;
  /** In the order of the Walkthrough. */
  links: Connection[];
  /** Whether only the old code had them all. */
  isOldUse: boolean;
}

export interface Folder {
  /** Unique at its level. */
  id: string;
  /** Empty for the top folder of the repository. */
  path: string;
  /** Whether folders inside it have a box of their own, so that it holds only the files next to them. */
  hasFoldersInside: boolean;
  cards: FolderCard[];
  /** The changed code of its cards. */
  pieces: Piece[];
  lines: ChangedLines;
  warnings: FolderWarning[];
  /** In the order of the folders they lead to. */
  uses: FolderUse[];
}

/** A folder's title, or a card in the folder. */
export interface FolderSpot {
  folder: Folder;
  /** The id of its `MapNode`. */
  card?: string;
}

/** One way to divide the cards of the map into folders. */
export interface FolderLevel {
  /** In the order of their paths. */
  folders: Folder[];
  mapFacts: MapFact[];
  /** The one card here for a card of a story, which can share its code with cards of other stories. */
  spotOf: (cardId: string | undefined) => FolderSpot | undefined;
}

export function nodesOf({ cards }: Pick<Folder, 'cards'>): MapNode[] {
  return cards.map(({ node }) => node);
}

interface PlacedCode extends FolderCard {
  filePath: string;
}

type FolderContent = Pick<Folder, 'path'> & { codes: PlacedCode[] };

/** Where the code is now, also when all that is left to show of the change are lines of an old file. */
function filePathOf(code: CodeRef): string {
  const { piece, place, symbol } = code;
  const isMoved = !isRemoved(code) && piece?.change.oldFilePath === place.filePath;

  return isMoved ? symbol.filePath : place.filePath;
}

/** A folder before the ones inside it, and all of them before the next one. */
function comparePaths(left: string, right: string): number {
  const [leftParts, rightParts] = [left.split('/'), right.split('/')];
  const index = leftParts.findIndex((part, at) => part !== rightParts[at]);

  return index === -1
    ? leftParts.length - rightParts.length
    : compareTexts(leftParts[index] ?? '', rightParts[index] ?? '');
}

/** Each piece of code with a card once, by file and then in the order of the stories. */
function codesOn(trees: readonly StoryTree[]): PlacedCode[] {
  const cards = trees.flatMap(({ story, nodes }) =>
    nodes
      .filter(({ kind }) => kind !== MapNodeKind.tag)
      .map((node) => ({ node, story: story.number })),
  );
  const cardsOf = lookupBy(cards, ({ node }) => codeKey(node.code));

  return uniqueBy(cards, ({ node }) => codeKey(node.code))
    .map((card) => ({
      ...card,
      ids: cardsOf(codeKey(card.node.code)).map(({ node }) => node.id),
      filePath: filePathOf(card.node.code),
    }))
    .sort((left, right) => comparePaths(left.filePath, right.filePath));
}

function foldersOf(filePath: string): string[] {
  return filePath.split('/').slice(0, -1);
}

/** The cards by folder, for a folder of at most so many parts. */
function divide(codes: readonly PlacedCode[], depth: number): FolderContent[] {
  const pathOf = ({ filePath }: PlacedCode): string =>
    foldersOf(filePath).slice(0, depth).join('/');
  const codesIn = lookupBy(codes, pathOf);

  return uniqueBy(codes.map(pathOf), (path) => path)
    .sort(comparePaths)
    .map((path) => ({ path, codes: [...codesIn(path)] }));
}

/**
 * From right below the folder that all the code shares to the deepest one. Of levels with the same
 * cards in each box, only the last, whose paths say more.
 */
function divisions(codes: readonly PlacedCode[]): FolderContent[][] {
  const all = codes.map(({ filePath }) => foldersOf(filePath));
  const [first] = all;

  if (first === undefined) {
    return [];
  }

  const split = first.findIndex((part, index) => all.some((folders) => folders[index] !== part));
  const shared = split === -1 ? first.length : split;
  const deepest = Math.max(...all.map(({ length }) => length));
  const levels = Array.from({ length: Math.max(1, deepest - shared) }, (_, index) =>
    divide(codes, shared + index + 1),
  );

  return levels.filter((level, index) => level.length !== levels[index + 1]?.length);
}

const MOST_COLUMNS = 6;

function inGrid(codes: readonly PlacedCode[]): FolderCard[] {
  const columns = Math.min(MOST_COLUMNS, Math.ceil(Math.sqrt(codes.length / 2)));

  return codes.map(({ node: { id, kind, code, notes }, story, ids }, index) => ({
    node: {
      id,
      kind,
      code,
      notes,
      isOldUse: false,
      column: index % columns,
      row: Math.floor(index / columns),
    },
    story,
    ids,
  }));
}

function folderOf({ path, codes }: FolderContent, index: number, paths: readonly string[]): Folder {
  const cards = inGrid(codes);
  const nodes = nodesOf({ cards });
  const pieces = nodes.flatMap(({ code }) => code.piece ?? []);
  const inside = path === '' ? '' : `${path}/`;

  return {
    id: `folder-${String(index)}`,
    path,
    hasFoldersInside: paths.some((other) => other !== path && other.startsWith(inside)),
    cards,
    pieces,
    lines: sumLines(pieces.map(({ lines }) => lines)),
    warnings: WARNING_KINDS.map((kind) => ({ kind, cards: countWithFact(nodes, kind) })).filter(
      (warning) => warning.cards > 0,
    ),
    uses: [],
  };
}

function spotsIn(folder: Folder): [string, FolderSpot][] {
  return folder.cards.flatMap(({ node, ids }) =>
    ids.map((id): [string, FolderSpot] => [id, { folder, card: node.id }]),
  );
}

function addUses(folders: readonly Folder[], connections: readonly Connection[]): void {
  const holding = new Map(
    folders.flatMap((folder) => folder.cards.map(({ node }) => [codeKey(node.code), folder])),
  );
  const linksFrom = lookupBy(connections, ({ from }) => holding.get(codeKey(from)));

  for (const from of folders) {
    const linksTo = lookupBy(linksFrom(from), ({ to }) => holding.get(codeKey(to)));

    from.uses = folders
      .filter((to) => to !== from && linksTo(to).length > 0)
      .map((to) => ({
        from,
        to,
        links: [...linksTo(to)],
        isOldUse: linksTo(to).every(({ isOldUse }) => isOldUse),
      }));
  }
}

interface FolderSources {
  trees: readonly StoryTree[];
  facts: readonly FactGroup[];
  connections: readonly Connection[];
}

/** From the highest level to the deepest; at least one when the map has a card. */
export function folderLevels({ trees, facts, connections }: FolderSources): FolderLevel[] {
  return divisions(codesOn(trees)).map((contents) => {
    const paths = contents.map(({ path }) => path);
    const folders = contents.map((content, index) => folderOf(content, index, paths));
    const spots = new Map(folders.flatMap(spotsIn));

    addUses(folders, connections);

    return {
      folders,
      mapFacts: mapFacts(
        facts,
        folders.map((folder) => ({ nodes: nodesOf(folder) })),
      ),
      spotOf: (cardId) => (cardId === undefined ? undefined : spots.get(cardId)),
    };
  });
}
