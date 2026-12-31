import type { LinkedCards } from '../../model/card-links.js';
import type { PickedLine } from '../../model/paths.js';
import { amount } from '../../text/amounts.js';
import { oldLinksInWords, plainWords, type WordsNamesAndPaths } from '../../text/code-words.js';
import { PLAIN, type FrameLook } from '../../ui/frame.js';
import { usesInWords } from '../pick/line-words.js';
import { boxNames, groupLineInWords } from '../pick/pick-text.js';
import { lookWords } from './group-text.js';

export interface LineStanding {
  look: FrameLook;
  /** How many pieces of code at its other end use the pick. */
  users?: number;
  /** How many of them the pick uses. */
  used?: number;
}

function usesOf(line: PickedLine['line']): string[] {
  const { first, second } = boxNames(line);
  const sides: [WordsNamesAndPaths, WordsNamesAndPaths, readonly LinkedCards[]][] = [
    [second, first, line.toFirst],
    [first, second, line.toSecond],
  ];

  return sides
    .filter(([, , links]) => links.length > 0)
    .map(([user, used, links]) => {
      const verb = links.every(({ isOldUse }) => isOldUse) ? ' referenced ' : ' references ';
      const times = links.length === 1 ? 'once' : amount(links.length, 'time');

      return `${plainWords([...user, verb, ...used])} ${times}`;
    });
}

function oldPartOf(line: PickedLine['line']): string[] {
  const old = [...line.toFirst, ...line.toSecond].filter(({ isOldUse }) => isOldUse).length;

  if (line.isOldUse) {
    return ['only in the old code'];
  }

  return old === 0 ? [] : [oldLinksInWords(old)];
}

/** For a screen reader. */
export function lineLabel(
  line: PickedLine['line'],
  { look, users = 0, used = 0 }: LineStanding = { look: PLAIN },
): string {
  const uses = [
    ...usesOf(line),
    ...oldPartOf(line),
    ...(line.isThrough ? ['through unchanged code'] : []),
    ...lookWords(look),
    ...usesInWords({ ins: users, outs: used }).map(({ text }) => text),
  ];

  return `${plainWords(groupLineInWords(line))}: ${uses.join(', ')}`;
}
