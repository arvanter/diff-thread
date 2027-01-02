import type { Connection } from '../../model/connections.js';
import { linkCount } from '../../model/group-links.js';
import {
  PickedKind,
  endsOf,
  type PickedLine,
  type PickedLinks,
  type PickedPieces,
} from '../../model/paths.js';
import type { DirectCount, PickCount, PickCounts } from '../../model/pick-counts.js';
import { amount, capitalized, numberInWords } from '../../text/amounts.js';
import { linkInWords, plainWords, type WordsNamesAndPaths } from '../../text/code-words.js';
import { REFERENCE_WORDS } from '../../text/words.js';
import type { FileNameOf } from '../boxes/file-names.js';
import { endNames, groupName } from '../boxes/group-text.js';

export interface PickText {
  /** What is picked, and how many pieces of code are linked with it directly. */
  label: WordsNamesAndPaths;
  /** What else there is to know, such as how many are further on. */
  after?: string;
  /** Absent for a link. */
  counts?: Pick<PickCounts, 'usedBy' | 'uses'>;
}

export interface PickFacts {
  counts: PickCounts;
  /** Whether at least one of its pieces is on the map. */
  hasCard: boolean;
  nameOfFile: FileNameOf;
}

function nameOf(picked: PickedPieces, nameOfFile: FileNameOf): WordsNamesAndPaths[number] {
  switch (picked.kind) {
    case PickedKind.code:
      return picked.code.symbol;
    case PickedKind.file:
      return { path: nameOfFile(picked.file.path), whole: picked.file.path };
    case PickedKind.group:
      return groupName(picked.group);
  }
}

function countInWords({ pieces, isAtLeast }: PickCount): string {
  return `${isAtLeast ? 'at least ' : ''}${numberInWords(pieces)}`;
}

function isNothingFound({ pieces, hasCodeWithoutCard }: DirectCount): boolean {
  return pieces === 0 && !hasCodeWithoutCard;
}

function directInWords(count: DirectCount, verb: string, nothing: string): string {
  if (isNothingFound(count)) {
    return nothing;
  }

  return `${verb} ${count.pieces === 0 ? 'code without a card' : countInWords(count)}`;
}

function linksInWords({ usedBy, uses }: PickCounts): string {
  return isNothingFound(usedBy) && isNothingFound(uses)
    ? 'no link found'
    : [
        directInWords(usedBy, REFERENCE_WORDS.in, 'no reference to it found'),
        directInWords(uses, REFERENCE_WORDS.out, 'no reference from it found'),
      ].join(', ');
}

export function piecesText(
  picked: PickedPieces,
  { counts, hasCard, nameOfFile }: PickFacts,
): Required<PickText> {
  const { furtherOn } = counts;

  return {
    counts,
    label: [nameOf(picked, nameOfFile), `: ${linksInWords(counts)}`],
    after: [
      ...(hasCard ? [] : ['It has no card on the map']),
      ...(furtherOn.pieces === 0
        ? []
        : [`${capitalized(countInWords(furtherOn))} more further on, softer`]),
      'The rest is faint',
    ].join('. '),
  };
}

/** For a link that is picked; undefined when both ends are on the map. */
export function endsText(endsWithCard: number): string | undefined {
  return ['Neither end has a card on the map', 'Only one end has a card on the map'][endsWithCard];
}

/** With its file, where both boxes of the line have the same name. */
export function boxNames(line: PickedLine['line']): Record<'first' | 'second', WordsNamesAndPaths> {
  const names = endNames(line);
  const isShared = plainWords([names.first]) === plainWords([names.second]);
  const withFile = (name: WordsNamesAndPaths[number]): WordsNamesAndPaths =>
    isShared && typeof name !== 'string' && 'filePath' in name
      ? [name, ' in ', { path: name.filePath }]
      : [name];

  return { first: withFile(names.first), second: withFile(names.second) };
}

export function groupLineInWords(line: PickedLine['line']): WordsNamesAndPaths {
  const { first, second } = boxNames(line);

  return [...first, ' and ', ...second, `, ${amount(linkCount(line), 'link')}`];
}

type IsOldUse = (link: Pick<Connection, 'from' | 'to'>) => boolean;

/** `isOldUse` is asked only about a link that is picked by itself. */
export function linksLabel(picked: PickedLinks, isOldUse: IsOldUse): WordsNamesAndPaths {
  if (picked.kind === PickedKind.link) {
    return linkInWords({ ...picked, isOldUse: isOldUse(picked) });
  }

  const { line, only } = picked;

  return only === undefined
    ? groupLineInWords(line)
    : linkInWords({ ...endsOf(only), isOldUse: only.isOldUse });
}
