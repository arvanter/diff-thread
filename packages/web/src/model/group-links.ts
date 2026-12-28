import { compareLinks, type LinkedCards } from './card-links.js';
import { lookupBy } from './collections.js';
import type { FileGroup, GroupFile } from './file-groups.js';
import type { PlacedCode } from './placed-code.js';

/** All the links between the cards of two things that hold cards. */
export interface LinkBetween<Holder> {
  /** Of the two the one that stands first. */
  first: Holder;
  second: Holder;
  /** Those that lead from the first to the second. */
  toSecond: LinkedCards[];
  toFirst: LinkedCards[];
  /** Whether only the old code had them all. */
  isOldUse: boolean;
  /** Whether they all run through code without a card. */
  isThrough: boolean;
}

export type GroupLink = LinkBetween<FileGroup>;

/** Between two files of one group. */
export type FileLink = LinkBetween<GroupFile>;

/** What a line between boxes, or one between files, stands for. */
export type LineLinks = Pick<LinkBetween<unknown>, 'toFirst' | 'toSecond'>;

export function linkCount({ toFirst, toSecond }: LineLinks): number {
  return toFirst.length + toSecond.length;
}

function linksBetween<Holder>(
  holders: readonly Holder[],
  pathsIn: (holder: Holder) => readonly string[],
  links: readonly LinkedCards[],
): LinkBetween<Holder>[] {
  const holding = new Map(
    holders.flatMap((holder) => pathsIn(holder).map((path) => [path, holder] as const)),
  );
  const holderOf = ({ filePath }: PlacedCode): Holder | undefined => holding.get(filePath);
  const inOrder = links
    .filter(({ from, to }) => holding.has(from.filePath) && holding.has(to.filePath))
    .sort(compareLinks);
  const linksFrom = lookupBy(inOrder, ({ from }) => holderOf(from));
  const linksTo = lookupBy(inOrder, ({ to }) => holderOf(to));

  return holders.flatMap((first, index) => {
    const toSecond = lookupBy(linksFrom(first), ({ to }) => holderOf(to));
    const toFirst = lookupBy(linksTo(first), ({ from }) => holderOf(from));

    return holders
      .slice(index + 1)
      .filter((second) => toSecond(second).length + toFirst(second).length > 0)
      .map((second) => ({
        first,
        second,
        toSecond: [...toSecond(second)],
        toFirst: [...toFirst(second)],
      }))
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

/** Each two linked groups once, in the order of the groups. */
export function groupLinks(
  groups: readonly FileGroup[],
  links: readonly LinkedCards[],
): GroupLink[] {
  return linksBetween(groups, ({ files }) => files.map(({ path }) => path), links);
}

/** Each two linked files of a group once, in the order of its files. */
export function fileLinks(
  { files }: Pick<FileGroup, 'files'>,
  links: readonly LinkedCards[],
): FileLink[] {
  return linksBetween(files, ({ path }) => [path], links);
}
