import type { LinkedCards } from './card-links.js';
import { sumLines, type ChangedLines } from './changed-lines.js';
import { isRemoved, isUnchanged } from './code-refs.js';
import { lookupBy, uniqueBy } from './collections.js';
import { hasWarning } from './map-facts.js';
import { fileName } from './names.js';
import type { PlacedCode } from './placed-code.js';

export interface GroupFile {
  path: string;
  /** In reading order. */
  cards: PlacedCode[];
  lines: ChangedLines;
  cardsWithWarning: number;
  /** Whether all its cards are for removed code. */
  isRemoved: boolean;
  /** Whether all its cards are for unchanged code. */
  isUnchanged: boolean;
  /** Whether another file on the map has the same name in another folder. */
  isNameShared?: true;
}

/** Whole files that mostly use each other, or all that have no link to another file on the map. */
export interface FileGroup {
  /** The code it has its name from; none for the files without a link to another one. */
  namedAfter?: PlacedCode;
  /** Those with the most cards first. */
  files: GroupFile[];
  /** In reading order. */
  cards: PlacedCode[];
}

export function isFile(end: FileGroup | GroupFile): end is GroupFile {
  return 'path' in end;
}

/** Where a card is among the groups. */
export interface GroupSpot {
  group: FileGroup;
  file: GroupFile;
  card: PlacedCode;
}

/** A whole group, or one file of it. */
export type GroupOrFile = Pick<GroupSpot, 'group'> & Partial<Pick<GroupSpot, 'file'>>;

function compareOrder(left: PlacedCode, right: PlacedCode): number {
  return left.order - right.order;
}

/** That of its first card. */
function orderOf({ cards }: Pick<FileGroup, 'cards'>): number {
  return cards[0]?.order ?? 0;
}

function mostCardsFirst(left: Pick<FileGroup, 'cards'>, right: Pick<FileGroup, 'cards'>): number {
  return right.cards.length - left.cards.length || orderOf(left) - orderOf(right);
}

function filesOf(codes: readonly PlacedCode[]): GroupFile[] {
  const codesIn = lookupBy(codes, ({ filePath }) => filePath);

  return uniqueBy(codes, ({ filePath }) => filePath).map(({ filePath }) => {
    const cards = [...codesIn(filePath)];
    const nodes = cards.map(({ node }) => node);

    return {
      path: filePath,
      cards,
      lines: sumLines(nodes.flatMap(({ code }) => code.piece?.lines ?? [])),
      cardsWithWarning: nodes.filter(hasWarning).length,
      isRemoved: nodes.every(({ code }) => isRemoved(code)),
      isUnchanged: nodes.every(({ code }) => isUnchanged(code)),
    };
  });
}

interface Growing {
  files: GroupFile[];
  order: number;
  /** A link inside it has two. */
  linkEnds: number;
  /** How many links it has with each other one. */
  near: Map<Growing, number>;
}

interface Join {
  first: Growing;
  second: Growing;
  gain: number;
}

function addNear(one: Growing, other: Growing, links: number): void {
  const all = (one.near.get(other) ?? 0) + links;

  one.near.set(other, all);
  other.near.set(one, all);
}

function eachAlone(files: readonly GroupFile[], links: readonly LinkedCards[]): Growing[] {
  const groups = files.map((file): Growing => ({
    files: [file],
    order: orderOf(file),
    linkEnds: 0,
    near: new Map(),
  }));
  const groupOf = new Map(files.map(({ path }, index) => [path, groups[index]]));

  for (const { from, to } of links) {
    const [one, other] = [groupOf.get(from.filePath), groupOf.get(to.filePath)];

    if (one !== undefined && other !== undefined) {
      one.linkEnds += 1;
      other.linkEnds += 1;

      if (one !== other) {
        addNear(one, other, 1);
      }
    }
  }

  return groups;
}

function compareJoins(left: Join, right: Join): number {
  return (
    right.gain - left.gain ||
    left.first.order - right.first.order ||
    left.second.order - right.second.order
  );
}

function bestJoin(groups: readonly Growing[], linkCount: number): Join | undefined {
  let best: Join | undefined;

  for (const first of groups) {
    for (const [second, links] of first.near) {
      const gain = 2 * linkCount * links - first.linkEnds * second.linkEnds;
      const found = { first, second, gain };

      if (
        gain > 0 &&
        first.order < second.order &&
        (best === undefined || compareJoins(found, best) < 0)
      ) {
        best = found;
      }
    }
  }

  return best;
}

function join({ first, second }: Join): void {
  first.files = [...first.files, ...second.files];
  first.linkEnds += second.linkEnds;
  first.near.delete(second);

  for (const [neighbour, links] of second.near) {
    neighbour.near.delete(second);

    if (neighbour !== first) {
      addNear(first, neighbour, links);
    }
  }
}

function joined(files: readonly GroupFile[], links: readonly LinkedCards[]): GroupFile[][] {
  let groups = eachAlone(files, links);
  let best = bestJoin(groups, links.length);

  while (best !== undefined) {
    const { second } = best;

    join(best);
    groups = groups.filter((group) => group !== second);
    best = bestJoin(groups, links.length);
  }

  return groups.map((group) => group.files);
}

/** The code with the most users; when none has two, the first that nothing uses, or else the first. */
function mostUsed(cards: readonly PlacedCode[], usersOf: (code: PlacedCode) => number): PlacedCode {
  const most = cards.reduce((best, card) => (usersOf(card) > usersOf(best) ? card : best));

  return usersOf(most) >= 2 ? most : (cards.find((card) => usersOf(card) === 0) ?? most);
}

function groupWith(files: readonly GroupFile[]): FileGroup {
  return {
    files: [...files].sort(mostCardsFirst),
    cards: files.flatMap(({ cards }) => cards).sort(compareOrder),
  };
}

function withSharedNames(files: readonly GroupFile[]): GroupFile[] {
  const withName = lookupBy(files, ({ path }) => fileName(path));

  return files.map((file) =>
    withName(fileName(file.path)).length === 1 ? file : { ...file, isNameShared: true },
  );
}

/**
 * Joins the two groups that gain most by it, until none do. Those with the most cards come first,
 * and last the files without a link to another file on the map.
 */
export function fileGroups(
  codes: readonly PlacedCode[],
  links: readonly LinkedCards[],
): FileGroup[] {
  const files = withSharedNames(filesOf([...codes].sort(compareOrder)));
  const direct = links.filter(({ isThrough }) => !isThrough);
  const linksTo = lookupBy(direct, ({ to }) => to.order);
  const linked = new Set(
    links
      .filter(({ from, to }) => from.filePath !== to.filePath)
      .flatMap(({ from, to }) => [from.filePath, to.filePath]),
  );
  const alone = files.filter(({ path }) => !linked.has(path));
  const groups = joined(
    files.filter(({ path }) => linked.has(path)),
    direct,
  )
    .map(groupWith)
    .map((group) => ({
      ...group,
      namedAfter: mostUsed(group.cards, ({ order }) => linksTo(order).length),
    }))
    .sort(mostCardsFirst);

  return alone.length === 0 ? groups : [...groups, groupWith(alone)];
}

export type GroupSpotOf = (cardId: string | undefined) => GroupSpot | undefined;

/** Cards of several stories for the same code have the same spot. */
export function groupSpots(groups: readonly FileGroup[]): GroupSpotOf {
  const all = groups.flatMap((group) =>
    group.files.flatMap((file) => file.cards.map((card) => ({ group, file, card }))),
  );
  const spots = new Map(all.flatMap((spot) => spot.card.ids.map((id) => [id, spot] as const)));

  return (cardId) => (cardId === undefined ? undefined : spots.get(cardId));
}
