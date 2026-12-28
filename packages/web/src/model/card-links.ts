import { codeKey, type CodeRef } from './code-refs.js';
import { compareTexts, lookupBy, uniqueBy } from './collections.js';
import { connectionKey, type Connection } from './connections.js';
import { linksPast } from './links-past.js';
import type { PlacedCode } from './placed-code.js';

/** All the ways in which one piece of code with a card uses another. */
export interface LinkedCards {
  from: PlacedCode;
  to: PlacedCode;
  /** Whether only the old code had them all. */
  isOldUse: boolean;
  /** Whether they all run through code without a card. */
  isThrough: boolean;
  /** The direct link, or else the first one of a way through code without a card. */
  toOpen: Connection;
}

export function compareLinks(left: LinkedCards, right: LinkedCards): number {
  return left.from.order - right.from.order || left.to.order - right.to.order;
}

function keyOf({ from, to }: LinkedCards): string {
  return `${String(from.order)} ${String(to.order)}`;
}

function lineOf({ to: { place } }: Connection): number {
  return place.line ?? Number.MAX_SAFE_INTEGER;
}

function compareWays(left: LinkedCards, right: LinkedCards): number {
  return (
    Number(left.isThrough) - Number(right.isThrough) ||
    Number(left.isOldUse) - Number(right.isOldUse) ||
    compareTexts(left.toOpen.to.place.filePath, right.toOpen.to.place.filePath) ||
    lineOf(left.toOpen) - lineOf(right.toOpen) ||
    compareTexts(connectionKey(left.toOpen), connectionKey(right.toOpen))
  );
}

/** How many other cards use a card, as a pick of it says. */
export type UsersOf = (card: PlacedCode) => number;

export function userCounts(links: readonly LinkedCards[]): UsersOf {
  const linksTo = lookupBy(links, ({ to }) => to.order);

  return ({ order }) => linksTo(order).length;
}

/** Each two of them once in each direction, in reading order: by the one that uses, then the other. */
export function cardLinks(
  codes: readonly PlacedCode[],
  connections: readonly Connection[],
): LinkedCards[] {
  const placed = new Map(codes.map((code) => [codeKey(code.node.code), code]));
  const placedOf = (code: CodeRef): PlacedCode | undefined => placed.get(codeKey(code));
  const past = linksPast(connections, (code) => placedOf(code) !== undefined);
  const ways = [
    ...connections.map((link) => ({ link, isThrough: false, toOpen: link })),
    ...past.map((link) => ({ link, isThrough: true, toOpen: link.start })),
  ].flatMap(({ link, ...way }) => {
    const [from, to] = [placedOf(link.from), placedOf(link.to)];

    return from === undefined || to === undefined || from === to
      ? []
      : [{ from, to, isOldUse: link.isOldUse, ...way }];
  });
  const waysWith = lookupBy(ways, keyOf);

  return uniqueBy(ways, keyOf)
    .map((way) => {
      const all = [...waysWith(keyOf(way))].sort(compareWays);

      return { ...(all[0] ?? way), isOldUse: all.every(({ isOldUse }) => isOldUse) };
    })
    .sort(compareLinks);
}
