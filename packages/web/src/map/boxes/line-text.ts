import type { GroupLink } from '../../model/group-links.js';
import { amount } from '../../text/amounts.js';
import { plainWords, type WordsNamesAndPaths } from '../../text/code-words.js';
import { PLAIN, type FrameLook } from '../../ui/frame.js';
import { usesInWords } from '../pick/line-words.js';
import { boxNames, groupLineInWords } from '../pick/pick-text.js';
import { lookWords } from './group-text.js';

/** How a line stands to the pick. */
export interface LineStanding {
  look: FrameLook;
  /** How many pieces of code at its other end use the pick. */
  users?: number;
  /** How many of them the pick uses. */
  used?: number;
}

function usesOf(line: GroupLink): string[] {
  const { first, second } = boxNames(line);
  const verb = line.isOldUse ? ' used ' : ' uses ';
  const sides: [WordsNamesAndPaths, WordsNamesAndPaths, number][] = [
    [second, first, line.toFirst.length],
    [first, second, line.toSecond.length],
  ];

  return sides
    .filter(([, , count]) => count > 0)
    .map(
      ([user, used, count]) =>
        `${plainWords([...user, verb, ...used])} ${count === 1 ? 'once' : amount(count, 'time')}`,
    );
}

/** For a screen reader. */
export function lineLabel(
  line: GroupLink,
  { look, users = 0, used = 0 }: LineStanding = { look: PLAIN },
): string {
  const uses = [
    ...usesOf(line),
    ...(line.isOldUse ? ['only in the old code'] : []),
    ...(line.isThrough ? ['through unchanged code'] : []),
    ...lookWords(look),
    ...usesInWords({ ins: users, outs: used }).map(({ text }) => text),
  ];

  return `${plainWords(groupLineInWords(line))}: ${uses.join(', ')}`;
}
