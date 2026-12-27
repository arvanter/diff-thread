import { ChangeKind, type SymbolId } from '@diffthread/core/types';
import type { FileGroup, GroupFile } from '../../model/file-groups.js';
import { amount, amountOfLines, numberInWords } from '../../text/amounts.js';
import { nameWords, plainWords, type NameWords } from '../../text/code-words.js';
import { visible } from '../../text/visible.js';
import { CHANGE_WORDS } from '../../text/words.js';
import { CardMode } from '../card-text.js';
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

/** Words of the page, or the name of code, which it has to set off from them. */
export function groupName({ namedAfter }: Pick<FileGroup, 'namedAfter'>): string | SymbolId {
  return namedAfter === undefined ? ON_THEIR_OWN : namedAfter.node.code.symbol;
}

/** Without its end cut off. */
export function wholeTitle(group: Pick<FileGroup, 'namedAfter'>): string {
  return plainWords([groupName(group)]);
}

export function cardCount({ cards }: Pick<FileGroup, 'cards'>): string {
  return amount(cards.length, 'card');
}

export function cardsWithWarning({ files }: Pick<FileGroup, 'files'>): number {
  return files.reduce((sum, file) => sum + file.cardsWithWarning, 0);
}

function warningWords(count: number): string[] {
  return count === 0 ? [] : [`${numberInWords(count)} with a warning`];
}

/** For a screen reader, with the whole name. */
export function groupLabel(group: FileGroup): string {
  const title = wholeTitle(group);
  const isAlone = group.namedAfter === undefined;

  return [
    isAlone ? title : `Group ${title}`,
    amount(group.files.length, 'file'),
    cardCount(group),
    ...warningWords(cardsWithWarning(group)),
    ...(isAlone ? [NO_LINK_FOUND] : []),
  ].join(', ');
}

function stateWords({ isRemoved, isUnchanged }: GroupFile): string[] {
  if (isRemoved) {
    return [CHANGE_WORDS[ChangeKind.removed]];
  }

  return isUnchanged ? ['unchanged'] : [];
}

/** For a screen reader, with the whole path. */
export function fileLabel(file: GroupFile, mode: CardMode): string {
  return [
    visible(file.path),
    cardCount(file),
    ...warningWords(file.cardsWithWarning),
    ...stateWords(file),
    ...(mode === CardMode.compact || file.isUnchanged ? [] : [amountOfLines(file.lines)]),
  ].join(', ');
}
