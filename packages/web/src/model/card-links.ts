import { codeKey, type CodeRef } from './code-refs.js';
import { lookupBy, uniqueBy } from './collections.js';
import type { Connection } from './connections.js';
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
}

export function compareLinks(left: LinkedCards, right: LinkedCards): number {
  return left.from.order - right.from.order || left.to.order - right.to.order;
}

function keyOf({ from, to }: LinkedCards): string {
  return `${String(from.order)} ${String(to.order)}`;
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
    ...connections.map((link) => ({ link, isThrough: false })),
    ...past.map((link) => ({ link, isThrough: true })),
  ].flatMap(({ link, isThrough }) => {
    const [from, to] = [placedOf(link.from), placedOf(link.to)];

    return from === undefined || to === undefined || from === to
      ? []
      : [{ from, to, isOldUse: link.isOldUse, isThrough }];
  });
  const waysWith = lookupBy(ways, keyOf);

  return uniqueBy(ways, keyOf)
    .map((way) => ({
      ...way,
      isOldUse: waysWith(keyOf(way)).every(({ isOldUse }) => isOldUse),
      isThrough: waysWith(keyOf(way)).every(({ isThrough }) => isThrough),
    }))
    .sort(compareLinks);
}
