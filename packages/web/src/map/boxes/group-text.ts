import { ChangeKind, type SymbolId } from '@diffthread/core/types';
import { isFile, type FileGroup, type GroupFile } from '../../model/file-groups.js';
import { LinkWay } from '../../model/link-way.js';
import { fileName } from '../../model/names.js';
import type { PickedLine } from '../../model/paths.js';
import type { PlacedCode } from '../../model/placed-code.js';
import { isDirect, type ReachedTogether } from '../../model/reach.js';
import type { ReviewedCount } from '../../model/reviewed.js';
import { amount, amountOfLines, amountReviewed, numberInWords } from '../../text/amounts.js';
import {
  nameWords,
  plainWords,
  type NameWords,
  type WordsNamesAndPaths,
} from '../../text/code-words.js';
import { visible } from '../../text/visible.js';
import { CHANGE_WORDS } from '../../text/words.js';
import { CardKind, FrameState, isFurtherOn, type FrameLook } from '../../ui/frame.js';
import { CardMode } from '../card-text.js';
import { cutName, type CutText } from '../fit-text.js';

export interface GroupTitle extends Pick<NameWords, 'part'> {
  name: CutText;
}

/** In letters, of a box and of a file. */
export const LONGEST_NAME = 34;

export const NO_LINK_FOUND = 'no link found to others on the map';

type LitLook = ReachedTogether & { state: typeof FrameState.lit };

/** Of a box, for all its files together. */
export type GroupLook = Exclude<FrameLook, { state: typeof FrameState.lit }> | LitLook;

const ON_THEIR_OWN = 'Files on their own';

/** The name of code, on a box or on a card in one. */
export function codeTitle(symbol: SymbolId): GroupTitle {
  const { part, name: whole } = nameWords(symbol);

  return part === undefined
    ? { name: { shown: cutName(whole, LONGEST_NAME), whole } }
    : { part, name: { shown: cutName(whole, LONGEST_NAME - `${part} `.length), whole } };
}

export function groupTitle({ namedAfter }: Pick<FileGroup, 'namedAfter'>): GroupTitle {
  return namedAfter === undefined
    ? { name: { shown: ON_THEIR_OWN, whole: ON_THEIR_OWN } }
    : codeTitle(namedAfter.node.code.symbol);
}

export function titleInWords({ part, name }: GroupTitle): string {
  return part === undefined ? name.shown : `${part} ${name.shown}`;
}

/** Words of the page, or the name of code, which it has to set off from them. */
export function groupName({ namedAfter }: Pick<FileGroup, 'namedAfter'>): string | SymbolId {
  return namedAfter === undefined ? ON_THEIR_OWN : namedAfter.node.code.symbol;
}

type LineEnds = Pick<PickedLine['line'], 'first' | 'second'>;

/** Of a line between two boxes, or two files, which show their folders only when others have the same name. */
export function endNames({
  first,
  second,
}: LineEnds): Record<keyof LineEnds, WordsNamesAndPaths[number]> {
  const nameOf = (end: FileGroup | GroupFile): WordsNamesAndPaths[number] =>
    isFile(end)
      ? { path: end.isNameShared ? end.path : fileName(end.path), whole: end.path }
      : groupName(end);

  return { first: nameOf(first), second: nameOf(second) };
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

const WAY_WORDS: Readonly<Record<LinkWay, string>> = {
  [LinkWay.in]: 'incoming',
  [LinkWay.out]: 'outgoing',
  [LinkWay.both]: 'both ways',
};

/** What a box says in place of its number of cards when nothing in it has a direct link. */
export function furtherOnOnly(look: GroupLook): string | undefined {
  return isFurtherOn(look) ? `${numberInWords(look.furtherOn)} further on` : undefined;
}

export function lookWords(look: FrameLook, furtherOn = 'further on'): string[] {
  switch (look.state) {
    case FrameState.picked:
      return ['picked'];
    case FrameState.end:
      return ['end of the picked line'];
    case FrameState.lit:
      return [
        WAY_WORDS[look.way],
        ...(isDirect(look) ? [] : [furtherOn]),
        `${amount(look.steps, 'step')} away`,
      ];
    default:
      return [];
  }
}

/** For a screen reader, of the button that picks the box: the box itself says what it holds. */
export function titleLabel(group: Pick<FileGroup, 'namedAfter'>, look: GroupLook): string {
  return [wholeTitle(group), ...lookWords(look, furtherOnOnly(look))].join(', ');
}

function stateWords({ isRemoved, isUnchanged }: GroupFile): string[] {
  if (isRemoved) {
    return [CHANGE_WORDS[ChangeKind.removed]];
  }

  return isUnchanged ? ['unchanged'] : [];
}

export function kindOfFile({ isRemoved, isUnchanged }: GroupFile): CardKind {
  if (isRemoved) {
    return CardKind.removed;
  }

  return isUnchanged ? CardKind.unchanged : CardKind.changed;
}

interface ShownFile {
  mode: CardMode;
  look: FrameLook;
  reviewed?: ReviewedCount;
  /** One of its cards, while its box is closed. */
  pickedCard?: PlacedCode | undefined;
}

/** For a screen reader, with the whole path. */
export function fileLabel(
  file: GroupFile,
  { mode, look, reviewed, pickedCard }: ShownFile,
): string {
  return [
    visible(file.path),
    cardCount(file),
    ...(reviewed === undefined || reviewed.all === 0 ? [] : [amountReviewed(reviewed)]),
    ...warningWords(file.cardsWithWarning),
    ...stateWords(file),
    ...(mode === CardMode.compact || file.isUnchanged ? [] : [amountOfLines(file.lines)]),
    ...lookWords(look),
    ...(pickedCard === undefined ? [] : [`${plainWords([pickedCard.node.code.symbol])} picked`]),
  ].join(', ');
}
