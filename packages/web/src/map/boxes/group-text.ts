import type { FileGroup } from '../../model/file-groups.js';
import { amount } from '../../text/amounts.js';
import { nameWords, type NameWords } from '../../text/code-words.js';
import { cutName, type CutText } from '../fit-text.js';

export interface GroupTitle extends Pick<NameWords, 'part'> {
  name: CutText;
}

/** In letters, of a box and of a file. */
export const LONGEST_NAME = 34;

export const NO_LINK_FOUND = 'no link found to others on the map';

const ON_THEIR_OWN = 'Files on their own';

export function groupTitle({ namedAfter }: Pick<FileGroup, 'namedAfter'>): GroupTitle {
  if (namedAfter === undefined) {
    return { name: { shown: ON_THEIR_OWN, whole: ON_THEIR_OWN } };
  }

  const { part, name: whole } = nameWords(namedAfter.node.code.symbol);

  return part === undefined
    ? { name: { shown: cutName(whole, LONGEST_NAME), whole } }
    : { part, name: { shown: cutName(whole, LONGEST_NAME - `${part} `.length), whole } };
}

export function cardCount({ cards }: Pick<FileGroup, 'cards'>): string {
  return amount(cards.length, 'card');
}
