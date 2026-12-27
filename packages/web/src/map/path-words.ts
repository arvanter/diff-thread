import { amount, listOf, numberInWords } from '../text/amounts.js';
import { circlePath, linkInWords, type WordsNamesAndPaths } from '../text/code-words.js';
import { isUnchanged, type CodeRef } from '../model/code-refs.js';
import { uniqueBy } from '../model/collections.js';
import { connectionKey, type Connection } from '../model/connections.js';
import type { FileGroup } from '../model/file-groups.js';
import type { LinkEnd } from '../model/followed-code.js';
import { linkCount } from '../model/group-links.js';
import { fileName } from '../model/names.js';
import {
  PickedKind,
  endsOf,
  hasLinks,
  hasPieces,
  linksOfLine,
  pickedCode,
  pickedLink,
  type CodePath,
  type Picked,
  type PickedLine,
} from '../model/paths.js';
import { groupName } from './boxes/group-text.js';
import { FILES_IN, folderName } from './folder-text.js';
import type { ShownPath } from './shown-path.js';

interface PathWords {
  /** Whose path it is. */
  title: WordsNamesAndPaths;
  /** What it holds, and what is known to be missing from it. */
  about: string;
}

function linkTitle(link: Pick<Connection, 'from' | 'to' | 'isOldUse'>): WordsNamesAndPaths {
  return [...linkInWords(link), ...(link.isOldUse ? [' in the old code'] : [])];
}

function hasOldLink({ links }: CodePath, ends: Pick<Connection, 'from' | 'to'>): boolean {
  const key = connectionKey(ends);

  return links.some((link) => link.isOldUse && connectionKey(link) === key);
}

function isOnlyOld({ links }: CodePath): boolean {
  return links.every(({ isOldUse }) => isOldUse);
}

function folderInWords(path: string): WordsNamesAndPaths[number] {
  return path === '' ? folderName(path) : { path };
}

function groupPathTitle(group: FileGroup): WordsNamesAndPaths {
  return group.namedAfter === undefined
    ? ['Path of the files on their own']
    : ['Path of the box ', groupName(group)];
}

function lineTitle({ line, only }: PickedLine): WordsNamesAndPaths {
  return only === undefined
    ? [
        `${amount(linkCount(line), 'link')} between `,
        groupName(line.first),
        ' and ',
        groupName(line.second),
      ]
    : linkTitle({ ...endsOf(only), isOldUse: only.isOldUse });
}

function titleOf(picked: Picked, path: CodePath): WordsNamesAndPaths {
  switch (picked.kind) {
    case PickedKind.story:
      return [`Path of story ${String(picked.story.number)}`];
    case PickedKind.code:
      return ['Path of ', picked.code.symbol];
    case PickedKind.link:
      return linkTitle({ ...picked, isOldUse: hasOldLink(path, picked) });
    case PickedKind.circle:
      return ['Circular dependency ', ...circlePath(picked.circle)];
    case PickedKind.folders:
      return [
        `${amount(path.links.length, isOnlyOld(path) ? 'old link' : 'link')} from `,
        folderInWords(picked.from),
        ' to ',
        folderInWords(picked.to),
      ];
    case PickedKind.file:
      return ['Path of ', { path: fileName(picked.file.path) }];
    case PickedKind.group:
      return groupPathTitle(picked.group);
    case PickedKind.groups:
      return lineTitle(picked);
  }
}

function storiesOf(codes: readonly CodeRef[]): string[] {
  const numbers = codes.flatMap(({ piece }) => piece?.storyNumber ?? []);
  const stories = uniqueBy(numbers, (number) => number);
  const [only] = stories;

  if (only === undefined) {
    return [];
  }

  return [
    stories.length === 1
      ? `in story ${String(only)}`
      : `in ${amount(stories.length, 'story', 'stories')}`,
  ];
}

function whatIsOnIt(picked: Picked, { codes }: CodePath): string {
  if (hasPieces(picked) && codes.length === pickedCode(picked).length) {
    return 'nothing else that changed was found on it';
  }

  const changed = codes.filter(({ piece }) => piece !== undefined).length;
  const unchanged = codes.filter(isUnchanged).length;
  const counts = [
    { count: changed, word: 'changed' },
    { count: unchanged, word: 'unchanged' },
    { count: codes.length - changed - unchanged, word: 'other' },
  ].filter(({ count }) => count > 0);
  const words = listOf(counts.map(({ count, word }) => `${numberInWords(count)} ${word}`));
  const pieces = counts.at(-1)?.count === 1 ? 'piece of code' : 'pieces of code';

  return [`${words} ${pieces}`, ...storiesOf(codes)].join(', ');
}

const WHICH_FOLDER: Record<LinkEnd, string> = { from: 'the first folder', to: 'the second folder' };

function filesMeant(picked: Picked): string[] {
  const [end, otherEnd] = picked.kind === PickedKind.folders ? (picked.filesOnlyAt ?? []) : [];

  if (end === undefined) {
    return [];
  }

  const folders = otherEnd === undefined ? WHICH_FOLDER[end] : 'both folders';

  return [`Only the ${FILES_IN} ${folders} are meant, not those further in`];
}

function linksMeant(picked: Picked, { links }: CodePath): readonly { isOldUse: boolean }[] {
  return picked.kind === PickedKind.groups && picked.only === undefined
    ? linksOfLine(picked)
    : links;
}

function whatIsSpecial({ picked, path, onMap: { withoutCard } }: ShownPath): string[] {
  const { links } = path;
  const old = linksMeant(picked, path).filter(({ isOldUse }) => isOldUse).length;
  const isInTitle =
    (hasLinks(picked) && pickedLink(picked) !== undefined && links.length === 1) ||
    (picked.kind === PickedKind.folders && old === links.length);

  return [
    ...filesMeant(picked),
    ...(withoutCard === 0
      ? []
      : [
          `${numberInWords(withoutCard)} of them ${withoutCard === 1 ? 'has' : 'have'} no card on the map`,
        ]),
    ...(old === 0 || isInTitle
      ? []
      : [`${numberInWords(old)} of its links ${old === 1 ? 'is' : 'are'} only in the old code`]),
  ];
}

function whereItMayGoOn({ withGap, withStop }: CodePath): string[] {
  const reasons = [
    ...(withGap.length === 0
      ? []
      : [`${amount(withGap.length, 'piece has', 'pieces have')} a gap`]),
    ...(withStop.length === 0
      ? []
      : [`at ${amount(withStop.length, 'piece')} not all links were loaded`]),
  ];

  return reasons.length === 0 ? [] : [`It may be longer: ${reasons.join(', and ')}`];
}

export function pathWords(shown: ShownPath): PathWords {
  const { picked, path } = shown;
  const sentences = [whatIsOnIt(picked, path), ...whatIsSpecial(shown), ...whereItMayGoOn(path)];

  return {
    title: titleOf(picked, path),
    about: sentences.map((sentence) => `${sentence}.`).join(' '),
  };
}
