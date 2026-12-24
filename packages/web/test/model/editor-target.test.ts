import {
  LeftOutReason,
  Side,
  type FileCode,
  type SymbolChange,
  type Walkthrough,
} from '@diffthread/core/types';
import { describe, expect, it } from 'vitest';
import type { CodeRef } from '../../src/model/code-refs.js';
import type { CodeSpot } from '../../src/model/code-spots.js';
import { NoTarget, type EditorTarget } from '../../src/model/editor-target.js';
import { reviewOf } from '../../src/model/review.js';
import { markedFile } from '../helpers/marked-file.js';
import {
  REPO,
  modified,
  packageOf,
  removed,
  story,
  symbolAt,
  unchanged,
} from '../helpers/review-package.js';

const FILE = 'src/pay.ts';
const pay = symbolAt(FILE, 'pay');
const other: FileCode = { repoId: REPO, head: { filePath: 'src/other.ts', text: 'one\ntwo\n' } };

type ToOpen = EditorTarget | NoTarget;

function targetOf(
  code: CodeRef,
  sources: FileCode[],
  { parts = {}, spot }: { parts?: Partial<Walkthrough>; spot?: CodeSpot } = {},
): ToOpen {
  return reviewOf(packageOf(parts, { sources })).details.toOpen(code, spot);
}

/** Of the piece that the only story begins with. */
function targetOfPiece(change: SymbolChange, sources: FileCode[], spot?: CodeSpot): ToOpen {
  const review = reviewOf(packageOf({ stories: [story(change)] }, { sources }));
  const piece = review.stories[0]?.first;

  if (piece === undefined) {
    throw new Error('the change has no piece');
  }

  return review.details.toOpen({ symbol: change.symbol, place: piece.place, piece }, spot);
}

function spotAt(filePath: string, line: number, side: Side = Side.head): CodeSpot {
  return { filePath, side, isExact: true, start: { line, column: 1 }, end: { line, column: 2 } };
}

describe('what the editor opens', () => {
  it('is the line under the title, in the file at its index in the package', () => {
    const { source, hunk } = markedFile(FILE, [' a', ' b', '-c', '+d', ' e']);

    expect(targetOfPiece(modified(pay, hunk()), [other, source])).toEqual({
      number: 1,
      filePath: FILE,
      line: 3,
    });
  });

  it('is the place that is open when the new code has it, also in another file', () => {
    const { source, hunk } = markedFile(FILE, [' a', '+b', '-c']);
    const change = modified(pay, hunk());

    expect(targetOfPiece(change, [other, source], spotAt(FILE, 1))).toMatchObject({ line: 1 });
    expect(targetOfPiece(change, [other, source], spotAt('src/other.ts', 2))).toEqual({
      number: 0,
      filePath: 'src/other.ts',
      line: 2,
    });
    expect(targetOfPiece(change, [other, source], spotAt(FILE, 2, Side.base))).toMatchObject({
      number: 1,
      line: 2,
    });
  });

  it('is a line of the new code while a place in the old code is open', () => {
    const { source, hunk } = markedFile(FILE, ['-z', ' a', '+b', '-c']);
    const change = modified(pay, hunk());

    expect(targetOfPiece(change, [source])).toMatchObject({ line: 2 });
    expect(targetOfPiece(change, [source], spotAt(FILE, 3, Side.base))).toMatchObject({ line: 2 });
  });

  it('is the line after the place in the old code that is open, also in another file', () => {
    const { source, hunk } = markedFile(FILE, ['+a', ' b', ' c', '-d', ' e', ' f']);
    const old = markedFile('src/new.ts', ['+x', '-y', ' z'], { oldFilePath: 'src/old.ts' });
    const change = modified(pay, hunk());
    const sources = [source, old.source];

    expect(targetOfPiece(change, sources)).toMatchObject({ number: 0, line: 1 });
    expect(targetOfPiece(change, sources, spotAt(FILE, 3, Side.base))).toMatchObject({
      number: 0,
      line: 4,
    });
    expect(targetOfPiece(change, sources, spotAt('src/old.ts', 1, Side.base))).toEqual({
      number: 1,
      filePath: 'src/new.ts',
      line: 2,
    });
  });

  it('is never a line past the end when old code is listed under the new name of its file', () => {
    const { source, hunk } = markedFile(FILE, [' a', ' b', '-c'], { oldFilePath: 'src/old.ts' });

    expect(targetOfPiece(modified(pay, hunk(2)), [source])).toEqual({
      number: 0,
      filePath: FILE,
      line: 2,
    });
  });

  it('says that there is no text, not that the code is gone, for a file that is too large now', () => {
    const { source, hunk } = markedFile(FILE, ['-a', ' b']);
    const tooLarge: FileCode = {
      ...source,
      head: { filePath: FILE, leftOut: LeftOutReason.tooLarge },
    };

    expect(targetOfPiece(modified(pay, hunk()), [tooLarge])).toBe(NoTarget.noText);
  });

  it('is nothing in a file that is gone, though the code goes on in another', () => {
    const gone = markedFile('src/gone.ts', ['-a', '-b']);
    const { source, hunk } = markedFile(FILE, [' a', '+b']);
    const change = { ...modified(pay, gone.hunk()), hunks: [gone.hunk(), hunk()] };
    const deleted: FileCode = { repoId: REPO, base: { filePath: 'src/gone.ts', text: 'a\nb\n' } };

    expect(targetOfPiece(change, [deleted, source])).toBe(NoTarget.removed);
    expect(
      targetOfPiece(modified(pay, hunk()), [deleted, source], spotAt('src/gone.ts', 1, Side.base)),
    ).toBe(NoTarget.removed);
  });

  it.each([
    { what: 'in the middle', lines: [' a', ' b', '-c', '-d', ' e', ' f'], line: 3 },
    { what: 'with other changes before it', lines: ['+z', ' a', '-c', ' e'], line: 3 },
    { what: 'at the end', lines: [' a', ' b', '-c'], line: 2 },
  ])('is the line after code that only lost lines $what', ({ lines, line }) => {
    const { source, hunk } = markedFile(FILE, lines, { oldFilePath: 'src/old.ts' });
    const first = lines.findIndex((text) => text.startsWith('-'));
    const change = { ...modified(pay, hunk(first)), oldFilePath: 'src/old.ts' };

    expect(targetOfPiece(change, [source])).toEqual({
      number: 0,
      filePath: FILE,
      line,
    });
  });

  it('is the first line for code whose line is not known', () => {
    const { source } = markedFile(FILE, [' a', ' b']);

    expect(
      targetOf({ symbol: pay, place: { filePath: FILE, isOldCode: false } }, [source]),
    ).toEqual({ number: 0, filePath: FILE, line: 1 });
  });

  it('is unchanged code too', () => {
    const { source } = markedFile(FILE, [' a', ' b']);
    const parts = { context: { symbols: [unchanged(pay, 2)], edges: [], frontier: [] } };
    const place = { filePath: FILE, line: 2, isOldCode: false };

    expect(targetOf({ symbol: pay, place }, [source], { parts })).toMatchObject({ line: 2 });
  });

  it('is nothing for code that only the old version has', () => {
    const { source, hunk } = markedFile(FILE, [' a', '-b']);
    const place = { filePath: FILE, line: 2, isOldCode: true };

    expect(targetOfPiece(removed(pay, hunk()), [source])).toBe(NoTarget.removed);
    expect(targetOf({ symbol: pay, place }, [source])).toBe(NoTarget.removed);
  });

  it('is nothing in a file whose new text is not in the package', () => {
    const { hunk } = markedFile(FILE, [' a', '+b']);
    const change = modified(pay, hunk());
    const leftOut: FileCode = {
      repoId: REPO,
      head: { filePath: FILE, leftOut: LeftOutReason.tooLarge },
    };
    const inOtherRepo: FileCode = { repoId: 'other', head: { filePath: FILE, text: 'a\nb\n' } };

    expect(targetOfPiece(change, [leftOut])).toBe(NoTarget.noText);
    expect(targetOfPiece(change, [inOtherRepo])).toBe(NoTarget.noText);
    expect(targetOfPiece(change, [])).toBe(NoTarget.noText);
  });
});
