import { describe, expect, it } from 'vitest';
import { changedLineNumbers, isBlankDiffLine, type DiffHunk } from '../src/types/index.js';

type HunkShape = Pick<DiffHunk, 'oldStart' | 'oldLines' | 'newStart' | 'newLines' | 'lines'>;

function hunk(shape: HunkShape): DiffHunk {
  return {
    repoId: 'repo',
    filePath: 'src/file.ts',
    oldNoNewlineAtEnd: false,
    newNoNewlineAtEnd: false,
    ...shape,
  };
}

describe('changedLineNumbers', () => {
  it('numbers removed lines on the base side and added lines on the head side', () => {
    expect(
      changedLineNumbers(
        hunk({
          oldStart: 10,
          oldLines: 5,
          newStart: 20,
          newLines: 6,
          lines: [' a', '-b', '+B', ' c', '-d', '+D1', '+D2', ' e'],
        }),
      ),
    ).toEqual({ base: [11, 13], head: [21, 23, 24] });
  });

  it('numbers a pure-add hunk from the line after its zero-line old start', () => {
    expect(
      changedLineNumbers(
        hunk({ oldStart: 3, oldLines: 0, newStart: 4, newLines: 2, lines: ['+x', '+y'] }),
      ),
    ).toEqual({ base: [], head: [4, 5] });
  });

  it('numbers a pure-delete hunk from its old start, with no head lines', () => {
    expect(
      changedLineNumbers(
        hunk({ oldStart: 7, oldLines: 2, newStart: 6, newLines: 0, lines: ['-x', '-y'] }),
      ),
    ).toEqual({ base: [7, 8], head: [] });
  });

  it('numbers a whole deleted file, whose head side starts at 0', () => {
    expect(
      changedLineNumbers(
        hunk({ oldStart: 1, oldLines: 3, newStart: 0, newLines: 0, lines: ['-a', '-b', '-c'] }),
      ),
    ).toEqual({ base: [1, 2, 3], head: [] });
  });

  it('numbers a slice taken from the middle of a hunk from the slice’s own starts', () => {
    expect(
      changedLineNumbers(
        hunk({
          oldStart: 14,
          oldLines: 2,
          newStart: 15,
          newLines: 3,
          lines: [' k', '-l', '+L1', '+L2'],
        }),
      ),
    ).toEqual({ base: [15], head: [16, 17] });
  });
});

describe('isBlankDiffLine', () => {
  it.each([
    ['+', true],
    ['-  \t', true],
    [' \r', true],
    ['+x', false],
    ['-  }', false],
    [' -', false],
  ])('%j is blank: %s', (text, blank) => {
    expect(isBlankDiffLine(text)).toBe(blank);
  });
});
