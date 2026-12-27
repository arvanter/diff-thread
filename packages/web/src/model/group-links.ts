import { compareLinks, type LinkedCards } from './card-links.js';
import { lookupBy } from './collections.js';
import type { FileGroup } from './file-groups.js';
import type { PlacedCode } from './placed-code.js';

/** All the links between the cards of two groups. */
export interface GroupLink {
  /** Of the two the group that stands first. */
  first: FileGroup;
  second: FileGroup;
  /** Those that lead from the first group to the second. */
  toSecond: LinkedCards[];
  toFirst: LinkedCards[];
  /** Whether only the old code had them all. */
  isOldUse: boolean;
  /** Whether they all run through code without a card. */
  isThrough: boolean;
}

/** Each two linked groups once, in the order of the groups. */
export function linkCount({ toFirst, toSecond }: Pick<GroupLink, 'toFirst' | 'toSecond'>): number {
  return toFirst.length + toSecond.length;
}

export function groupLinks(
  groups: readonly FileGroup[],
  links: readonly LinkedCards[],
): GroupLink[] {
  const holding = new Map(
    groups.flatMap((group) => group.files.map(({ path }) => [path, group] as const)),
  );
  const groupOf = ({ filePath }: PlacedCode): FileGroup | undefined => holding.get(filePath);
  const inOrder = [...links].sort(compareLinks);
  const linksFrom = lookupBy(inOrder, ({ from }) => groupOf(from));
  const linksTo = lookupBy(inOrder, ({ to }) => groupOf(to));

  return groups.flatMap((first, index) => {
    const toSecond = lookupBy(linksFrom(first), ({ to }) => groupOf(to));
    const toFirst = lookupBy(linksTo(first), ({ from }) => groupOf(from));

    return groups
      .slice(index + 1)
      .map((second) => ({
        first,
        second,
        toSecond: [...toSecond(second)],
        toFirst: [...toFirst(second)],
      }))
      .filter((pair) => linkCount(pair) > 0)
      .map((pair) => {
        const all = [...pair.toSecond, ...pair.toFirst];

        return {
          ...pair,
          isOldUse: all.every(({ isOldUse }) => isOldUse),
          isThrough: all.every(({ isThrough }) => isThrough),
        };
      });
  });
}
