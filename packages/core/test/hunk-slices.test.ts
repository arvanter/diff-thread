import { describe, expect, it } from 'vitest';
import { ts } from 'ts-morph';
import {
  ownerOfLine,
  sliceHunk,
  symbolsTouchingLine,
  type HunkOwners,
} from '../src/pipeline/hunk-slices.js';
import { indexSymbols } from '../src/pipeline/symbol-index.js';
import { changedLineNumbers, type DiffHunk } from '../src/types/index.js';

interface HunkShape {
  oldStart: number;
  oldLines: number;
  newStart: number;
  newLines: number;
  lines: string[];
  oldNoNewlineAtEnd?: boolean;
  newNoNewlineAtEnd?: boolean;
}

function hunk(shape: HunkShape): DiffHunk {
  return {
    repoId: 'repo',
    filePath: 'src/file.ts',
    oldNoNewlineAtEnd: false,
    newNoNewlineAtEnd: false,
    ...shape,
  };
}

function owners(changed: Record<string, string>, context: Record<string, string> = {}): HunkOwners {
  return {
    changed: (side, line) => changed[`${side}:${String(line)}`] ?? 'unknown',
    context: (oldLine, newLine) => context[`${String(oldLine)}/${String(newLine)}`],
  };
}

describe('sliceHunk', () => {
  it('passes a hunk with a single owner through unchanged', () => {
    const original = hunk({
      oldStart: 1,
      oldLines: 3,
      newStart: 1,
      newLines: 3,
      lines: [' a', '-b', '+B', ' c'],
    });

    expect(sliceHunk(original, owners({ 'base:2': 'F', 'head:2': 'F' }))).toEqual([
      { owner: 'F', hunk: original },
    ]);
  });

  it('splits two owners, sending the context between them to the owner that contains it', () => {
    const original = hunk({
      oldStart: 1,
      oldLines: 6,
      newStart: 1,
      newLines: 6,
      lines: [' a', '-b', '+B', ' c', ' d', '-e', '+E', ' f'],
    });
    const changed = { 'base:2': 'F', 'head:2': 'F', 'base:5': 'G', 'head:5': 'G' };

    expect(sliceHunk(original, owners(changed, { '3/3': 'F', '4/4': 'G' }))).toEqual([
      {
        owner: 'F',
        hunk: hunk({
          oldStart: 1,
          oldLines: 3,
          newStart: 1,
          newLines: 3,
          lines: [' a', '-b', '+B', ' c'],
        }),
      },
      {
        owner: 'G',
        hunk: hunk({
          oldStart: 4,
          oldLines: 3,
          newStart: 4,
          newLines: 3,
          lines: [' d', '-e', '+E', ' f'],
        }),
      },
    ]);
  });

  it('leaves out context between two owners that neither contains', () => {
    const original = hunk({
      oldStart: 1,
      oldLines: 6,
      newStart: 1,
      newLines: 6,
      lines: [' a', '-b', '+B', ' c', ' d', '-e', '+E', ' f'],
    });
    const changed = { 'base:2': 'F', 'head:2': 'F', 'base:5': 'G', 'head:5': 'G' };

    expect(sliceHunk(original, owners(changed)).map((slice) => slice.hunk)).toEqual([
      hunk({ oldStart: 1, oldLines: 2, newStart: 1, newLines: 2, lines: [' a', '-b', '+B'] }),
      hunk({ oldStart: 5, oldLines: 2, newStart: 5, newLines: 2, lines: ['-e', '+E', ' f'] }),
    ]);
  });

  it('keeps every slice contiguous when context owners interleave', () => {
    const original = hunk({
      oldStart: 1,
      oldLines: 4,
      newStart: 1,
      newLines: 4,
      lines: ['-b', '+B', ' c', ' d', '-e', '+E'],
    });
    const changed = { 'base:1': 'F', 'head:1': 'F', 'base:4': 'G', 'head:4': 'G' };

    expect(
      sliceHunk(original, owners(changed, { '2/2': 'G', '3/3': 'F' })).map(
        (slice) => slice.hunk.lines,
      ),
    ).toEqual([
      ['-b', '+B'],
      ['-e', '+E'],
    ]);
  });

  it('starts a mid-hunk pure-add slice after the last old line before it', () => {
    const original = hunk({
      oldStart: 1,
      oldLines: 1,
      newStart: 1,
      newLines: 2,
      lines: ['-b', '+B', '+N'],
    });

    expect(sliceHunk(original, owners({ 'base:1': 'F', 'head:1': 'F', 'head:2': 'M' }))).toEqual([
      {
        owner: 'F',
        hunk: hunk({ oldStart: 1, oldLines: 1, newStart: 1, newLines: 1, lines: ['-b', '+B'] }),
      },
      {
        owner: 'M',
        hunk: hunk({ oldStart: 1, oldLines: 0, newStart: 2, newLines: 1, lines: ['+N'] }),
      },
    ]);
  });

  it('gives each no-newline flag to the slice holding that side last line', () => {
    const original = hunk({
      oldStart: 5,
      oldLines: 1,
      newStart: 5,
      newLines: 1,
      lines: ['-lastA', '+lastB'],
      oldNoNewlineAtEnd: true,
      newNoNewlineAtEnd: true,
    });

    expect(sliceHunk(original, owners({ 'base:5': 'F', 'head:5': 'G' }))).toEqual([
      {
        owner: 'F',
        hunk: hunk({
          oldStart: 5,
          oldLines: 1,
          newStart: 4,
          newLines: 0,
          lines: ['-lastA'],
          oldNoNewlineAtEnd: true,
        }),
      },
      {
        owner: 'G',
        hunk: hunk({
          oldStart: 5,
          oldLines: 0,
          newStart: 5,
          newLines: 1,
          lines: ['+lastB'],
          newNoNewlineAtEnd: true,
        }),
      },
    ]);
  });

  it('slices pure-add and pure-delete hunks', () => {
    const added = hunk({ oldStart: 3, oldLines: 0, newStart: 4, newLines: 2, lines: ['+x', '+y'] });
    const deleted = hunk({
      oldStart: 3,
      oldLines: 2,
      newStart: 2,
      newLines: 0,
      lines: ['-x', '-y'],
    });

    expect(
      sliceHunk(added, owners({ 'head:4': 'F', 'head:5': 'G' })).map((slice) => slice.hunk),
    ).toEqual([
      hunk({ oldStart: 3, oldLines: 0, newStart: 4, newLines: 1, lines: ['+x'] }),
      hunk({ oldStart: 3, oldLines: 0, newStart: 5, newLines: 1, lines: ['+y'] }),
    ]);
    expect(
      sliceHunk(deleted, owners({ 'base:3': 'F', 'base:4': 'G' })).map((slice) => slice.hunk),
    ).toEqual([
      hunk({ oldStart: 3, oldLines: 1, newStart: 2, newLines: 0, lines: ['-x'] }),
      hunk({ oldStart: 4, oldLines: 1, newStart: 2, newLines: 0, lines: ['-y'] }),
    ]);
  });

  it('gives an owner that returns after another owner a slice of its own', () => {
    const original = hunk({
      oldStart: 1,
      oldLines: 3,
      newStart: 1,
      newLines: 0,
      lines: ['-a', '-b', '-c'],
    });

    expect(
      sliceHunk(original, owners({ 'base:1': 'F', 'base:2': 'G', 'base:3': 'F' })).map(
        (slice) => slice.owner,
      ),
    ).toEqual(['F', 'G', 'F']);
  });

  it('keeps one slice for a line owned on both sides by the same identity', () => {
    const original = hunk({
      oldStart: 2,
      oldLines: 1,
      newStart: 2,
      newLines: 1,
      lines: ['-x', '+y'],
    });

    expect(sliceHunk(original, owners({ 'base:2': 'new.ts#f', 'head:2': 'new.ts#f' }))).toEqual([
      { owner: 'new.ts#f', hunk: original },
    ]);
  });
});

describe('ownerOfLine', () => {
  const lines = [
    "import { a } from './a';",
    '',
    '/** Doc. */',
    'export function f() {',
    '  const x = 1;',
    '',
    '  return x;',
    '}',
    '// stray',
    'class C {',
    '  m() {',
    '    go();',
    '  }',
    '  n() {} o() {}',
    '}',
    "router.get('/x', () => {",
    '  go();',
    '});',
    'function g() {}  function h() {}',
    'export const A = 1, B = 2;',
    'export const P = 1,',
    '  Q = 2;',
  ];
  const sourceFile = ts.createSourceFile(
    '/repo/f.ts',
    lines.join('\n'),
    ts.ScriptTarget.Latest,
    true,
  );
  const entries = indexSymbols(sourceFile);
  const owner = (line: number): unknown => ownerOfLine(sourceFile, entries, line);

  it('gives a line inside a declaration, JSDoc and blank lines included, to that declaration', () => {
    expect([3, 4, 5, 6, 7, 8].map(owner)).toEqual(Array(6).fill({ qualifiedName: 'f' }));
  });

  it('gives a line to the innermost symbol that contains all of it', () => {
    expect(owner(12)).toEqual({ qualifiedName: 'C.m' });
    expect(owner(14)).toEqual({ qualifiedName: 'C' });
    expect(owner(15)).toEqual({ qualifiedName: 'C' });
    expect(owner(22)).toEqual({ qualifiedName: 'Q' });
  });

  it('gives loose logic, and top-level lines no symbol contains whole, to the module symbol', () => {
    expect(owner(17)).toEqual({ qualifiedName: '<module>' });
    expect(owner(19)).toEqual({ qualifiedName: '<module>' });
    expect(owner(20)).toEqual({ qualifiedName: '<module>' });
  });

  it('marks imports, stray top-level comments and blank lines as outside declarations', () => {
    expect([1, 2, 9].map(owner)).toEqual(Array(3).fill({ reason: 'outside-declarations' }));
  });

  it('marks a line past the end of the parsed file as outside declarations', () => {
    expect(owner(lines.length + 5)).toEqual({ reason: 'outside-declarations' });
  });

  it('lists every symbol whose span touches a line, in index order', () => {
    const touching = (line: number): string[] =>
      symbolsTouchingLine(sourceFile, entries, line).map((entry) => entry.qualifiedName);

    expect(touching(19)).toEqual(['<module>', 'g', 'h']);
    expect(touching(14)).toEqual(['C', 'C.n', 'C.o']);
    expect(touching(1)).toEqual([]);
  });
});

describe('sliceHunk and changedLineNumbers agree on line numbers', () => {
  const byParity: HunkOwners = {
    changed: (_side, line) => (line % 2 === 0 ? 'even' : 'odd'),
    context: () => undefined,
  };

  const sliced = (whole: DiffHunk): { base: number[]; head: number[] } => {
    const numbers = sliceHunk(whole, byParity).map((slice) => changedLineNumbers(slice.hunk));
    const ascending = (left: number, right: number): number => left - right;

    return {
      base: numbers.flatMap((side) => side.base).sort(ascending),
      head: numbers.flatMap((side) => side.head).sort(ascending),
    };
  };

  it.each([
    [
      'a mixed hunk',
      {
        oldStart: 10,
        oldLines: 5,
        newStart: 20,
        newLines: 6,
        lines: [' a', '-b', '+B', ' c', '-d', '+D1', '+D2', ' e'],
      },
    ],
    [
      'a pure add after a zero-line old start',
      { oldStart: 3, oldLines: 0, newStart: 4, newLines: 3, lines: ['+x', '+y', '+z'] },
    ],
    [
      'a pure delete with no head lines',
      { oldStart: 7, oldLines: 3, newStart: 6, newLines: 0, lines: ['-x', '-y', '-z'] },
    ],
    [
      'a whole deleted file starting at head line 0',
      { oldStart: 1, oldLines: 4, newStart: 0, newLines: 0, lines: ['-a', '-b', '-c', '-d'] },
    ],
    [
      'a whole added file starting at base line 0',
      { oldStart: 0, oldLines: 0, newStart: 1, newLines: 4, lines: ['+a', '+b', '+c', '+d'] },
    ],
  ])('numbers the slices of %s exactly as the whole hunk', (_name, shape) => {
    const whole = hunk(shape);

    expect(sliceHunk(whole, byParity).length).toBeGreaterThan(1);
    expect(sliced(whole)).toEqual(changedLineNumbers(whole));
  });
});
