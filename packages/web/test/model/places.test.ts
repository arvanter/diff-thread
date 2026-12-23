import { DiffLineMarker, type DiffHunk } from '@diffthread/core/types';
import { describe, expect, it } from 'vitest';
import { placeOf } from '../../src/model/places.js';
import { added, hunkOf, modified, removed, symbolAt } from '../helpers/review-package.js';

const FILE = 'src/new.ts';
const pay = symbolAt(FILE, 'pay');
const styles = symbolAt('src/card.ts', 'Card.<styles>');

function hunk(filePath: string, start: number, ...lines: string[]): DiffHunk {
  const count = (marker: string): number => lines.filter((line) => !line.startsWith(marker)).length;

  return {
    ...hunkOf(filePath, 0, 0),
    oldStart: start,
    oldLines: count(DiffLineMarker.added),
    newStart: start + 100,
    newLines: count(DiffLineMarker.removed),
    lines,
  };
}

describe('placeOf', () => {
  it('gives the first changed line that has code, in the new code when the hunk has one there', () => {
    const change = modified(pay, hunk(FILE, 4, ' a', '-old', '+', '+  ', '+new'));

    expect(placeOf(change)).toEqual({ filePath: FILE, line: 107, isOldCode: false });
  });

  it('goes on to the next hunk when the first one only changes blank lines', () => {
    const change = modified(pay, hunk(FILE, 4, '-', '+ '), hunk(FILE, 40, '+new'));

    expect(placeOf(change)).toEqual({ filePath: FILE, line: 140, isOldCode: false });
  });

  it('gives the old line, under the old path, when the code there was only removed', () => {
    const change = { ...modified(pay, hunk(FILE, 4, ' a', '-old')), oldFilePath: 'src/old.ts' };

    expect(placeOf(change)).toEqual({ filePath: 'src/old.ts', line: 5, isOldCode: true });
  });

  it('gives a removed piece its old line, also when the hunk adds other code', () => {
    const change = removed(pay, hunk(FILE, 4, '+other', '-old'));

    expect(placeOf(change)).toEqual({ filePath: FILE, line: 4, isOldCode: true });
  });

  it('gives the first blank line when every changed line is blank', () => {
    expect(placeOf(added(pay, hunk(FILE, 4, ' a', '+', '+ ')))).toEqual({
      filePath: FILE,
      line: 105,
      isOldCode: false,
    });
    expect(placeOf(modified(pay, hunk(FILE, 4, ' a', '-')))).toEqual({
      filePath: FILE,
      line: 5,
      isOldCode: true,
    });
  });

  it('names the linked file that changed, by its own path, not the file of the class', () => {
    const change = {
      ...modified(styles, hunk('src/b.css', 4, '-old')),
      oldFilePath: 'src/old-card.ts',
    };

    expect(placeOf(change)).toEqual({ filePath: 'src/b.css', line: 4, isOldCode: true });
  });

  it('gives the line of the declaration when no changed line is the piece’s own', () => {
    expect(placeOf({ ...modified(pay), line: 9, oldFilePath: 'src/old.ts' })).toEqual({
      filePath: FILE,
      line: 9,
      isOldCode: false,
    });
    expect(placeOf({ ...removed(pay), line: 9, oldFilePath: 'src/old.ts' })).toEqual({
      filePath: 'src/old.ts',
      line: 9,
      isOldCode: true,
    });
    expect(placeOf(modified(pay))).toEqual({ filePath: FILE, isOldCode: false });
  });
});
