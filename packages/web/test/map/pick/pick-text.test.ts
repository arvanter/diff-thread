import { describe, expect, it } from 'vitest';
import { endsText, linksLabel, piecesText } from '../../../src/map/pick/pick-text.js';
import type { CodeRef } from '../../../src/model/code-refs.js';
import type { FileGroup } from '../../../src/model/file-groups.js';
import type { GroupLink } from '../../../src/model/group-links.js';
import { PickedKind, type PickedLinks, type PickedPieces } from '../../../src/model/paths.js';
import type { PickCounts } from '../../../src/model/pick-counts.js';
import { reviewOf, type Review } from '../../../src/model/review.js';
import { nameInWords, type WordsNamesAndPaths } from '../../../src/text/code-words.js';
import { found } from '../../helpers/found.js';
import { linkedFiles } from '../../helpers/linked-files.js';

/** A name of code in backticks, and a path in brackets. */
function wordsOf(words: WordsNamesAndPaths): string {
  return words
    .map((part) => {
      if (typeof part === 'string') {
        return part;
      }

      return 'path' in part ? `[${part.path}]` : `\`${nameInWords(part)}\``;
    })
    .join('');
}

interface Numbers {
  usedBy?: Partial<PickCounts['usedBy']>;
  uses?: Partial<PickCounts['uses']>;
  furtherOn?: Partial<PickCounts['furtherOn']>;
}

function countsOf({ usedBy, uses, furtherOn }: Numbers): PickCounts {
  const none = { pieces: 0, isAtLeast: false };

  return {
    usedBy: { ...none, hasCodeWithoutCard: false, ...usedBy },
    uses: { ...none, hasCodeWithoutCard: false, ...uses },
    furtherOn: { ...none, ...furtherOn },
  };
}

const REVIEW = reviewOf(linkedFiles(['a', 'b', 'c'], 'a/a1 > b/b1'));

function groupAt({ groupedFiles: { groups } }: Review, index: number): FileGroup {
  return found(groups.at(index));
}

function codeNamed(name: string): CodeRef {
  const codes = REVIEW.groupedFiles.groups.flatMap(({ cards }) =>
    cards.map(({ node }) => node.code),
  );

  return found(codes.find(({ symbol }) => symbol.qualifiedName === name));
}

const GROUP: PickedPieces = { kind: PickedKind.group, group: groupAt(REVIEW, 0) };
const CODE: PickedPieces = { kind: PickedKind.code, code: codeNamed('a1') };

function textOf(
  picked: PickedPieces,
  numbers: Numbers,
  hasCard = true,
): { label: string; after: string } {
  const { label, after } = piecesText(picked, {
    counts: countsOf(numbers),
    hasCard,
    nameOfFile: (path) => `short name of ${path}`,
  });

  return { label: wordsOf(label), after };
}

const labelFor = (numbers: Numbers): string => textOf(GROUP, numbers).label;

describe('the label of a pick of code', () => {
  const numbers = { usedBy: { pieces: 38 }, uses: { pieces: 19 } };

  it('names a box by the code that it is named after', () => {
    expect(textOf(GROUP, numbers).label).toBe('`a1`: referenced by 38, references 19');
  });

  it('says of the files on their own what they are', () => {
    const group = groupAt(REVIEW, -1);

    expect(textOf({ kind: PickedKind.group, group }, {}).label).toBe(
      'Files on their own: no link found',
    );
  });

  it('names a file as the caller asks for', () => {
    const file = found(groupAt(REVIEW, 0).files[0]);

    expect(textOf({ kind: PickedKind.file, file }, numbers).label).toBe(
      '[short name of src/a.ts]: referenced by 38, references 19',
    );
  });

  it('names a piece of code', () => {
    expect(textOf(CODE, numbers).label).toBe('`a1`: referenced by 38, references 19');
  });

  it('has the numbers for one, and for more than a thousand', () => {
    expect(labelFor({ usedBy: { pieces: 1 }, uses: { pieces: 1204 } })).toBe(
      '`a1`: referenced by 1, references 1,204',
    );
  });

  it('says of each number by itself that it may be too small', () => {
    expect(labelFor({ usedBy: { pieces: 3, isAtLeast: true }, uses: { pieces: 2 } })).toBe(
      '`a1`: referenced by at least 3, references 2',
    );
    expect(labelFor({ usedBy: { pieces: 3 }, uses: { pieces: 2, isAtLeast: true } })).toBe(
      '`a1`: referenced by 3, references at least 2',
    );
  });

  it('says that nothing was found, and never zero, also when there may be more', () => {
    for (const isAtLeast of [false, true]) {
      const none = { pieces: 0, isAtLeast };

      expect(labelFor({ usedBy: none, uses: { pieces: 2 } })).toBe(
        '`a1`: no reference to it found, references 2',
      );
      expect(labelFor({ usedBy: { pieces: 3 }, uses: none })).toBe(
        '`a1`: referenced by 3, no reference from it found',
      );
      expect(labelFor({ usedBy: none, uses: none })).toBe('`a1`: no link found');
    }
  });

  it('says so when only code without a card is linked directly', () => {
    const beside = { pieces: 0, isAtLeast: true, hasCodeWithoutCard: true };

    expect(labelFor({ usedBy: beside, uses: { pieces: 2 } })).toBe(
      '`a1`: referenced by code without a card, references 2',
    );
    expect(labelFor({ usedBy: { pieces: 3 }, uses: beside })).toBe(
      '`a1`: referenced by 3, references code without a card',
    );
    expect(labelFor({ usedBy: beside })).toBe(
      '`a1`: referenced by code without a card, no reference from it found',
    );
    expect(labelFor({ uses: beside })).toBe(
      '`a1`: no reference to it found, references code without a card',
    );
    expect(labelFor({ usedBy: beside, uses: beside })).toBe(
      '`a1`: referenced by code without a card, references code without a card',
    );
  });

  it('counts the cards when code without one is linked beside them', () => {
    const some = { pieces: 3, isAtLeast: true, hasCodeWithoutCard: true };

    expect(labelFor({ usedBy: some, uses: some })).toBe(
      '`a1`: referenced by at least 3, references at least 3',
    );
  });
});

describe('the words after a pick of code', () => {
  const afterFor = (furtherOn: Numbers['furtherOn'], hasCard = true): string =>
    textOf(CODE, { ...(furtherOn === undefined ? {} : { furtherOn }) }, hasCard).after;

  it('say how many are further on, and that the rest is faint', () => {
    expect(afterFor({ pieces: 106 })).toBe('106 more further on, softer. The rest is faint');
    expect(afterFor({ pieces: 1 })).toBe('1 more further on, softer. The rest is faint');
    expect(afterFor({ pieces: 106, isAtLeast: true })).toBe(
      'At least 106 more further on, softer. The rest is faint',
    );
  });

  it('say only that the rest is faint when none is further on', () => {
    expect(afterFor(undefined)).toBe('The rest is faint');
    expect(afterFor({ isAtLeast: true })).toBe('The rest is faint');
  });

  it('say first of code without a card that it has none', () => {
    expect(afterFor({ pieces: 2 }, false)).toBe(
      'It has no card on the map. 2 more further on, softer. The rest is faint',
    );
    expect(afterFor(undefined, false)).toBe('It has no card on the map. The rest is faint');
  });
});

describe('the label of a picked line and of a link', () => {
  const lineIn = (...links: string[]): GroupLink =>
    found(reviewOf(linkedFiles(['a', 'b'], ...links)).groupedFiles.links[0]);
  const labelOf = (picked: PickedLinks, isOldUse = false): string =>
    wordsOf(linksLabel(picked, () => isOldUse));
  const linkOf = (from: string, to: string): PickedLinks => ({
    kind: PickedKind.link,
    from: codeNamed(from),
    to: codeNamed(to),
  });

  it('names both boxes and counts all links between them, the old ones too', () => {
    const line = lineIn('a/a1 > b/b1', 'b/b2 > a/a1', 'a/a1 - b/b2');

    expect(labelOf({ kind: PickedKind.groups, line })).toBe('`a1` and `b1`, 3 links');
  });

  it('says so of one link', () => {
    const line = lineIn('a/a1 > b/b1');

    expect(labelOf({ kind: PickedKind.groups, line })).toBe('`a1` and `b1`, 1 link');
  });

  it('names the two pieces of the one link that is meant, as it is itself', () => {
    const line = lineIn('a/a1 > b/b1', 'b/b2 - a/a2');
    const [now, before] = [line.toSecond[0], line.toFirst[0]].map(found);

    expect(labelOf({ kind: PickedKind.groups, line, only: found(now) }, true)).toBe(
      '`a1` references `b1`',
    );
    expect(labelOf({ kind: PickedKind.groups, line, only: found(before) })).toBe(
      '`b2` referenced `a2`',
    );
  });

  it('names the two pieces of a single link, of the new code and of the old', () => {
    expect(labelOf(linkOf('a1', 'b1'))).toBe('`a1` references `b1`');
    expect(labelOf(linkOf('a1', 'b1'), true)).toBe('`a1` referenced `b1`');
  });
});

describe('the ends of a link', () => {
  it('are named only when one has no card on the map', () => {
    expect([0, 1, 2].map(endsText)).toEqual([
      'Neither end has a card on the map',
      'Only one end has a card on the map',
      undefined,
    ]);
  });
});
