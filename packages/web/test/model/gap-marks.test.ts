import {
  LeftOutReason,
  Side,
  UnresolvedReason,
  type EdgeUse,
  type FileCode,
  type SymbolId,
} from '@diffthread/core/types';
import { describe, expect, it } from 'vitest';
import { codeFiles } from '../../src/model/code-files.js';
import { gapMarks, type GapMark } from '../../src/model/gap-marks.js';
import { reviewOf } from '../../src/model/review.js';
import { markedFile } from '../helpers/marked-file.js';
import { REPO, gap, modified, packageOf, story, symbolAt } from '../helpers/review-package.js';

const { interfaceMember, anyTyped } = UnresolvedReason;
const FILE = 'src/pay.ts';
const pay = symbolAt(FILE, 'pay');
const template = symbolAt('src/page.ts', 'Page.<template>');

interface Found {
  text: string;
  uses: EdgeUse[];
  from?: SymbolId;
  reason?: UnresolvedReason;
}

function use(start: [number, number], end: [number, number], rest: Partial<EdgeUse> = {}): EdgeUse {
  return {
    side: Side.head,
    start: { line: start[0], column: start[1] },
    end: { line: end[0], column: end[1] },
    ...rest,
  };
}

const changed = markedFile(FILE, ['-old', ' a', '+b', ' c'], { oldFilePath: 'src/was.ts' });

function marksIn(filePath: string, gaps: readonly Found[], sources: FileCode[]): GapMark[] {
  const hunks = sources.includes(changed.source) ? [changed.hunk()] : [];
  const reviewPackage = packageOf(
    {
      stories: [story({ ...modified(pay, ...hunks), oldFilePath: 'src/was.ts' })],
      edgeUses: gaps.map(({ text, uses, from = pay, reason = interfaceMember }) => ({
        edge: gap(from, text, reason),
        uses,
      })),
    },
    { sources },
  );
  const review = reviewOf(reviewPackage);
  const file = codeFiles(reviewPackage, review).listedAs({ repoId: REPO, filePath });

  return file === undefined ? [] : gapMarks(review.gaps)(file);
}

function inWords(marks: readonly GapMark[]): string[] {
  return marks.map(({ gap: { text }, row, spot }) => {
    const place = spot.isExact ? '' : ', somewhere';

    return `${text} under row ${String(row)}${place}`;
  });
}

describe('gapMarks', () => {
  const { source } = changed;

  it('gives each gap in a file with the row it is in, its characters, its code and the reason', () => {
    const [mark, ...rest] = marksIn(
      FILE,
      [{ text: 'x.log(...)', uses: [use([2, 0], [2, 1])] }],
      [source],
    );

    expect(rest).toEqual([]);
    expect(mark).toMatchObject({
      gap: { text: 'x.log(...)', code: { piece: { storyNumber: 1 } } },
      reason: UnresolvedReason.interfaceMember,
      row: 2,
      spot: { start: { line: 2, column: 0 }, end: { line: 2, column: 1 }, isExact: true },
    });
  });

  it('has them from top to bottom and from left to right, also several on one line', () => {
    expect(
      inWords(
        marksIn(
          FILE,
          [
            { text: 'third', uses: [use([3, 4], [3, 5])] },
            { text: 'second', uses: [use([1, 6], [1, 7]), use([3, 1], [3, 2])] },
            { text: 'first', uses: [use([1, 2], [1, 9])] },
            { text: 'long', uses: [use([2, 9], [3, 1])] },
            { text: 'old', uses: [use([3, 9], [3, 10], { side: Side.base })] },
            { text: 'new', uses: [use([2, 0], [2, 1])] },
            { text: 'gone', uses: [use([2, 8], [2, 9], { side: Side.base })] },
          ],
          [source],
        ),
      ),
    ).toEqual([
      'first under row 1',
      'second under row 1',
      'gone under row 1',
      'new under row 2',
      'long under row 3',
      'second under row 3',
      'third under row 3',
      'old under row 3',
    ]);
  });

  it('has those of the new code first, and then goes by where they end, their text and the reason', () => {
    const inOldCode = { side: Side.base };
    const found = [
      { text: 'old', uses: [use([3, 0], [3, 1], inOldCode)] },
      { text: 'b', uses: [use([3, 4], [3, 9])] },
      { text: 'a', uses: [use([3, 4], [3, 9])] },
      { text: 'a', uses: [use([3, 4], [3, 9])], reason: anyTyped },
      { text: 'short', uses: [use([3, 4], [3, 6])] },
    ];
    const inOrder = ['short interface-member', 'a any-typed', 'a interface-member'];
    const wordsOf = (gaps: readonly Found[]): string[] =>
      marksIn(FILE, gaps, [source]).map(({ gap: { text }, reason }) => `${text} ${reason}`);

    for (const gaps of [found, [...found].reverse()]) {
      expect(wordsOf(gaps)).toEqual([...inOrder, 'b interface-member', 'old interface-member']);
    }
  });

  it('puts one that goes over several lines at the last of them', () => {
    expect(
      inWords(marksIn(FILE, [{ text: 'map[key]', uses: [use([1, 0], [3, 1])] }], [source])),
    ).toEqual(['map[key] under row 3']);
  });

  it('finds one in the old code of a renamed file', () => {
    const uses = [use([1, 0], [1, 3], { side: Side.base })];

    expect(inWords(marksIn(FILE, [{ text: 'gone()', uses }], [source]))).toEqual([
      'gone() under row 0',
    ]);
  });

  it('finds one in the file of a template, and not in the file of its component', () => {
    const html = markedFile('src/page.html', ['+<a>', ' </a>']).source;
    const component = markedFile('src/page.ts', [' a', ' b']).source;
    const gaps = [
      { text: 'open', from: template, uses: [use([2, 0], [2, 2], { filePath: 'src/page.html' })] },
    ];

    expect(inWords(marksIn('src/page.html', gaps, [html, component]))).toEqual([
      'open under row 1',
    ]);
    expect(marksIn('src/page.ts', gaps, [html, component])).toEqual([]);
  });

  it('puts one whose own place is not known at the start of its template', () => {
    const uses = [use([2, 3], [9, 0], { exact: false })];

    expect(inWords(marksIn(FILE, [{ text: 'save', uses }], [source]))).toEqual([
      'save under row 2, somewhere',
    ]);
  });

  it('leaves out one whose line is not in the package', () => {
    const leftOut = { repoId: REPO, head: { filePath: FILE, leftOut: LeftOutReason.tooLarge } };

    expect(marksIn(FILE, [{ text: 'x', uses: [use([2, 0], [2, 1])] }], [leftOut])).toEqual([]);
  });

  it('does not mix up a renamed file with a new one at its old path', () => {
    const renamed = markedFile(FILE, [' a'], { oldFilePath: 'src/was.ts' }).source;
    const inItsPlace = markedFile('src/was.ts', ['+a', '+b']).source;
    const uses = [use([1, 0], [1, 1], { side: Side.base })];

    expect(marksIn('src/was.ts', [{ text: 'x', uses }], [renamed, inItsPlace])).toEqual([]);
    expect(marksIn(FILE, [{ text: 'x', uses }], [renamed, inItsPlace])).toHaveLength(1);
  });
});
