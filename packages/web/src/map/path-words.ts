import { amount, listOf, numberInWords } from '../amounts.js';
import { circlePath, linkInWords, type WordsAndNames } from '../code-words.js';
import { isUnchanged, type CodeRef } from '../model/code-refs.js';
import { uniqueBy } from '../model/collections.js';
import { connectionKey } from '../model/connections.js';
import { PickedKind, type CodePath, type Picked } from '../model/paths.js';
import type { ShownPath } from './shown-path.js';

interface PathWords {
  /** Whose path it is. */
  title: WordsAndNames;
  /** What it holds, and what is known to be missing from it. */
  about: string;
}

function linkTitle(from: CodeRef, to: CodeRef, { links }: CodePath): WordsAndNames {
  const key = connectionKey({ from, to });
  const isOldUse = links.some((link) => link.isOldUse && connectionKey(link) === key);

  return [...linkInWords({ from, to, isOldUse }), ...(isOldUse ? [' in the old code'] : [])];
}

function titleOf(picked: Picked, path: CodePath): WordsAndNames {
  switch (picked.kind) {
    case PickedKind.story:
      return [`Path of story ${String(picked.story.number)}`];
    case PickedKind.code:
      return ['Path of ', picked.code.symbol];
    case PickedKind.link:
      return linkTitle(picked.from, picked.to, path);
    case PickedKind.circle:
      return ['Circular dependency ', ...circlePath(picked.circle)];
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
  if (picked.kind === PickedKind.code && codes.length === 1) {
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

function whatIsSpecial({ picked, path: { links }, onMap: { withoutCard } }: ShownPath): string[] {
  const old = links.filter(({ isOldUse }) => isOldUse).length;
  const isInTitle = picked.kind === PickedKind.link && links.length === 1;

  return [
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
