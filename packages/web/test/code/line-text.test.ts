import { Side } from '@diffthread/core/types';
import { describe, expect, it } from 'vitest';
import {
  PlaceState,
  SegmentKind,
  endInWords,
  marksOn,
  segmentsOf,
  startOfLine,
  type Segment,
  type TextMark,
} from '../../src/code/line-text.js';
import type { CodeSpot } from '../../src/model/code-spots.js';
import { LineEnd } from '../../src/model/line-ends.js';
import { HIDDEN_TEXT } from '../helpers/hidden-text.js';

const { plain, escaped, rightToLeft } = SegmentKind;
const RIGHT_TO_LEFT = [
  { script: 'Hebrew', word: 'שלום' },
  { script: 'Arabic', word: 'مرحبا' },
  { script: 'Arabic presentation forms', word: 'ﷲ' },
  { script: 'Syriac', word: 'ܫܠܡܐ' },
  { script: 'Adlam', word: '𞤀𞤁' },
];

function segment(kind: SegmentKind, text: string, isMarked = false): Segment {
  return { kind, text, isMarked };
}

/** The line with its marked parts between brackets. */
function marked(text: string, ...marks: readonly TextMark[]): string {
  return segmentsOf(text, marks)
    .map((part) => (part.isMarked ? `[${part.text}]` : part.text))
    .join('');
}

describe('the segments of a line', () => {
  it('are the line itself when every character shows', () => {
    const line = '\tconst naïve = "<b>名前 😀</b>"; // {{ 1 + 1 }}  ';

    expect(segmentsOf(line)).toEqual([segment(plain, line)]);
    expect(segmentsOf('')).toEqual([]);
  });

  it.each(HIDDEN_TEXT)('write out $what, as in a name', ({ text, shown }) => {
    const segments = segmentsOf(text);

    expect(segments.map((part) => part.text).join('')).toBe(shown);
    expect(
      segments.every(({ kind, text: part }) => (kind === escaped) === part.startsWith('\\')),
    ).toBe(true);
  });

  it('write out a carriage return, and every space but the ordinary one', () => {
    expect(segmentsOf('a b\u00a0c\u3000\u2009;\r')).toEqual([
      segment(plain, 'a b'),
      segment(escaped, '\\u{a0}'),
      segment(plain, 'c'),
      segment(escaped, '\\u{3000}\\u{2009}'),
      segment(plain, ';'),
      segment(escaped, '\\r'),
    ]);
  });

  it.each(RIGHT_TO_LEFT)('keep text in $script apart from the code around it', ({ word }) => {
    expect(segmentsOf(`f("${word}", "${word}", 1)`)).toEqual([
      segment(plain, 'f("'),
      segment(rightToLeft, word),
      segment(plain, '", "'),
      segment(rightToLeft, word),
      segment(plain, '", 1)'),
    ]);
  });

  it('have words read from right to left in one part, up to anything else', () => {
    expect(segmentsOf('שלום  עולם , טוב\u061cשנה ')).toEqual([
      segment(rightToLeft, 'שלום  עולם'),
      segment(plain, ' , '),
      segment(rightToLeft, 'טוב'),
      segment(escaped, '\\u{61c}'),
      segment(rightToLeft, 'שנה'),
      segment(plain, ' '),
    ]);
  });

  it('are marked from one column up to another', () => {
    expect(marked('pay(log)', { start: 4, end: 7 })).toBe('pay([log])');
    expect(marked('pay(log)', { start: 0, end: 8 })).toBe('[pay(log)]');
    expect(marked('pay(log)', { start: 4, end: 7 }, { start: 0, end: 3 })).toBe('[pay]([log])');
  });

  it('are marked across characters that are written out or read from right to left', () => {
    const line = 'a\u200b\u200bb = שלום';

    expect(marked(line, { start: 2, end: 4 })).toBe('a\\u{200b}[\\u{200b}][b] = שלום');
    expect(marked(line, { start: 5, end: 9 })).toBe('a\\u{200b}\\u{200b}b [= ][של]ום');
  });

  it('are marked once where two places overlap, and not where there is nothing to mark', () => {
    expect(marked('a.b.c', { start: 0, end: 5 }, { start: 0, end: 3 })).toBe('[a.b][.c]');
    expect(marked('a.b.c', { start: 2, end: 2 }, { start: 5, end: 9 })).toBe('a.b.c');
    expect(marked('a.b.c', { start: 4, end: 9 })).toBe('a.b.[c]');
  });
});

describe('what is marked on a line', () => {
  function spot(
    start: [number, number],
    end: [number, number],
    rest?: Partial<CodeSpot>,
  ): CodeSpot {
    const [from, to] = [start, end].map(([line, column]) => ({ line, column }));

    return {
      side: Side.head,
      filePath: 'src/pay.ts',
      start: from ?? { line: 1, column: 0 },
      end: to ?? { line: 1, column: 0 },
      isExact: true,
      ...rest,
    };
  }

  it('is the part of each place that is on it', () => {
    const row = { base: 7, head: 9, text: '  .get(url) ' };

    expect(marksOn(row, [spot([9, 3], [9, 6]), spot([9, 7], [9, 10])])).toEqual([
      { start: 3, end: 6 },
      { start: 7, end: 10 },
    ]);
    expect(marksOn(row, [spot([8, 4], [9, 11])])).toEqual([{ start: 2, end: 11 }]);
    expect(marksOn(row, [spot([9, 3], [10, 1])])).toEqual([{ start: 3, end: 12 }]);
    expect(marksOn(row, [spot([8, 4], [10, 1])])).toEqual([{ start: 2, end: 12 }]);
    expect(marksOn({ head: 9, text: '  ' }, [spot([8, 4], [10, 1])])).toEqual([
      { start: 2, end: 2 },
    ]);
  });

  it('is nothing of a place on another line, on the other side or without a place of its own', () => {
    const row = { base: 7, head: 9, text: 'pay();' };
    const elsewhere = [
      spot([8, 0], [8, 3]),
      spot([10, 0], [10, 3]),
      spot([9, 0], [9, 3], { side: Side.base }),
      spot([1, 0], [20, 0], { isExact: false }),
    ];

    expect(marksOn(row, elsewhere)).toEqual([]);
    expect(marksOn({ base: 9, text: 'pay();' }, [spot([9, 0], [9, 3])])).toEqual([]);
    expect(marksOn(row, [spot([7, 0], [7, 3], { side: Side.base })])).toEqual([
      { start: 0, end: 3 },
    ]);
  });

  it('is one column further after a byte-order mark, which places don’t count', () => {
    const first = spot([1, 0], [1, 3]);

    expect(marksOn({ head: 1, text: '\ufeffpay();' }, [first])).toEqual([{ start: 1, end: 4 }]);
    expect(marksOn({ head: 1, text: 'pay();' }, [first])).toEqual([{ start: 0, end: 3 }]);
    expect(marksOn({ head: 2, text: '\ufeffpay();' }, [spot([2, 0], [2, 3])])).toEqual([
      { start: 0, end: 3 },
    ]);
  });
});

describe('the end of a line in words', () => {
  const { unix, windows, none } = LineEnd;

  it.each([
    {
      end: { before: unix, now: windows },
      words: 'Only its line ending changed, to a Windows one (CRLF)',
    },
    {
      end: { before: windows, now: unix },
      words: 'Only its line ending changed, from a Windows one (CRLF)',
    },
    { end: { before: none, now: unix }, words: 'Only the line break at its end was added' },
    { end: { before: none, now: windows }, words: 'Only the line break at its end was added' },
    { end: { before: windows, now: none }, words: 'Only the line break at its end was removed' },
    { end: { now: none }, words: 'No line break at its end' },
  ])('are “$words”', ({ end, words }) => {
    expect(endInWords(end)).toBe(words);
  });
});

describe('the start of a line', () => {
  it('is all of it up to 2,000 characters', () => {
    expect(startOfLine('a'.repeat(2000))).toHaveLength(2000);
    expect(startOfLine('a'.repeat(2001))).toHaveLength(2000);
  });

  it('goes on to the end of the place the reviewer is at, unless that is too far', () => {
    const text = 'a'.repeat(30_000);
    const open = (end: number): TextMark => ({ start: end - 3, end, place: PlaceState.open });

    expect(startOfLine(text, [open(40)])).toHaveLength(2000);
    expect(startOfLine(text, [open(2600), open(40)])).toHaveLength(2600);
    expect(startOfLine(text, [open(20_000)])).toHaveLength(20_000);
    expect(startOfLine(text, [open(20_001)])).toHaveLength(2000);
    expect(startOfLine(text, [{ start: 2500, end: 2600, place: PlaceState.other }])).toHaveLength(
      2000,
    );
    expect(startOfLine(text, [{ start: 2500, end: 2600 }])).toHaveLength(2000);
  });

  it('never ends with half a character', () => {
    expect(startOfLine(`${'a'.repeat(1999)}😀`)).toBe('a'.repeat(1999));
    expect(startOfLine(`${'a'.repeat(1998)}😀b`)).toBe(`${'a'.repeat(1998)}😀`);
  });
});
