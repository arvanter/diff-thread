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

describe('sliceHunk with changed blank lines', () => {
  const linesOf = (slices: { owner: string; hunk: DiffHunk }[]): [string, string[]][] =>
    slices.map((slice) => [slice.owner, slice.hunk.lines]);

  it('gives a blank line between two owners to the code above it', () => {
    const original = hunk({
      oldStart: 0,
      oldLines: 0,
      newStart: 1,
      newLines: 3,
      lines: ['+a1', '+', '+b1'],
    });

    expect(
      linesOf(sliceHunk(original, owners({ 'head:1': 'A', 'head:2': 'K', 'head:3': 'B' }))),
    ).toEqual([
      ['A', ['+a1', '+']],
      ['B', ['+b1']],
    ]);
  });

  it('gives a blank line that starts its run to the code below it', () => {
    const original = hunk({
      oldStart: 1,
      oldLines: 2,
      newStart: 1,
      newLines: 6,
      lines: [' x', '+', '+b1', '+', '+c1', ' y'],
    });
    const changed = { 'head:2': 'K', 'head:3': 'B', 'head:4': 'K', 'head:5': 'C' };

    expect(linesOf(sliceHunk(original, owners(changed)))).toEqual([
      ['B', [' x', '+', '+b1', '+']],
      ['C', ['+c1', ' y']],
    ]);
  });

  it('joins a blank line at the end of its run to the changed code, with unchanged code after it', () => {
    const original = hunk({
      oldStart: 1,
      oldLines: 3,
      newStart: 1,
      newLines: 4,
      lines: [' x', '+b1', '+', ' y', '-z'],
    });
    const changed = { 'head:2': 'B', 'head:3': 'K', 'base:3': 'Z' };

    expect(linesOf(sliceHunk(original, owners(changed)))).toEqual([
      ['B', [' x', '+b1', '+']],
      ['Z', ['-z']],
    ]);
  });

  it('joins removed blank lines the same way, above first', () => {
    const between = hunk({
      oldStart: 1,
      oldLines: 3,
      newStart: 0,
      newLines: 0,
      lines: ['-a1', '-', '-b1'],
    });
    const leading = hunk({
      oldStart: 1,
      oldLines: 5,
      newStart: 1,
      newLines: 1,
      lines: [' x', '-', '-b1', '-', '-c1'],
    });

    expect(
      linesOf(sliceHunk(between, owners({ 'base:1': 'A', 'base:2': 'K', 'base:3': 'B' }))),
    ).toEqual([
      ['A', ['-a1', '-']],
      ['B', ['-b1']],
    ]);
    expect(
      linesOf(
        sliceHunk(leading, owners({ 'base:2': 'K', 'base:3': 'B', 'base:4': 'K', 'base:5': 'C' })),
      ),
    ).toEqual([
      ['B', [' x', '-', '-b1', '-']],
      ['C', ['-c1']],
    ]);
  });

  it('moves several blank lines in a row together', () => {
    const original = hunk({
      oldStart: 0,
      oldLines: 0,
      newStart: 1,
      newLines: 4,
      lines: ['+a1', '+', '+', '+b1'],
    });
    const changed = { 'head:1': 'A', 'head:2': 'K', 'head:3': 'K', 'head:4': 'B' };

    expect(linesOf(sliceHunk(original, owners(changed)))).toEqual([
      ['A', ['+a1', '+', '+']],
      ['B', ['+b1']],
    ]);
  });

  it('counts a line of spaces, tabs or a carriage return as blank', () => {
    const original = hunk({
      oldStart: 0,
      oldLines: 0,
      newStart: 1,
      newLines: 5,
      lines: ['+a1\r', '+  ', '+\t', '+\r', '+b1\r'],
    });
    const changed = { 'head:1': 'A', 'head:2': 'K', 'head:3': 'K', 'head:4': 'K', 'head:5': 'B' };

    expect(linesOf(sliceHunk(original, owners(changed)))).toEqual([
      ['A', ['+a1\r', '+  ', '+\t', '+\r']],
      ['B', ['+b1\r']],
    ]);
  });

  it.each([
    ['an import', "+import { x } from './x';"],
    ['a comment', '+// note'],
  ])('leaves a blank line with %s of its own owner where it is', (_name, code) => {
    const original = hunk({
      oldStart: 0,
      oldLines: 0,
      newStart: 1,
      newLines: 4,
      lines: ['+a1', '+', code, '+b1'],
    });
    const changed = { 'head:1': 'A', 'head:2': 'O', 'head:3': 'O', 'head:4': 'B' };

    expect(linesOf(sliceHunk(original, owners(changed)))).toEqual([
      ['A', ['+a1']],
      ['O', ['+', code]],
      ['B', ['+b1']],
    ]);
  });

  it('never joins a blank line to code changed the other way when unchanged code is in reach', () => {
    const addedBlank = hunk({
      oldStart: 1,
      oldLines: 2,
      newStart: 1,
      newLines: 2,
      lines: ['-a1', '+', ' y'],
    });
    const removedBlank = hunk({
      oldStart: 1,
      oldLines: 2,
      newStart: 1,
      newLines: 2,
      lines: ['+a1', '-', ' y'],
    });

    expect(linesOf(sliceHunk(addedBlank, owners({ 'base:1': 'A', 'head:1': 'K' })))).toEqual([
      ['A', ['-a1']],
      ['K', ['+', ' y']],
    ]);
    expect(linesOf(sliceHunk(removedBlank, owners({ 'head:1': 'A', 'base:1': 'K' })))).toEqual([
      ['A', ['+a1']],
      ['K', ['-', ' y']],
    ]);
  });

  it('returns a hunk left with one owner exactly as given, context included', () => {
    const original = hunk({
      oldStart: 1,
      oldLines: 2,
      newStart: 1,
      newLines: 4,
      lines: [' x', '+a1', '+', ' y'],
    });

    expect(sliceHunk(original, owners({ 'head:2': 'A', 'head:3': 'K' }))).toEqual([
      { owner: 'A', hunk: original },
    ]);
  });
});

describe('sliceHunk with a blank piece and no code beside it', () => {
  const linesOf = (slices: { owner: string; hunk: DiffHunk }[]): [string, string[]][] =>
    slices.map((slice) => [slice.owner, slice.hunk.lines]);

  it('shows a blank piece with the nearest line of code above it, the neighbour keeping that line', () => {
    const original = hunk({
      oldStart: 1,
      oldLines: 6,
      newStart: 1,
      newLines: 7,
      lines: [' s', '-a', '+A', ' b', '+', ' d', '-o', '+O', ' e'],
    });
    const changed = { 'base:2': 'A', 'head:2': 'A', 'head:4': 'K', 'base:5': 'O', 'head:6': 'O' };

    expect(sliceHunk(original, owners(changed, { '3/3': 'A' }))).toEqual([
      {
        owner: 'A',
        hunk: hunk({
          oldStart: 1,
          oldLines: 3,
          newStart: 1,
          newLines: 3,
          lines: [' s', '-a', '+A', ' b'],
        }),
      },
      {
        owner: 'K',
        hunk: hunk({ oldStart: 3, oldLines: 1, newStart: 3, newLines: 2, lines: [' b', '+'] }),
      },
      {
        owner: 'O',
        hunk: hunk({
          oldStart: 5,
          oldLines: 2,
          newStart: 6,
          newLines: 2,
          lines: ['-o', '+O', ' e'],
        }),
      },
    ]);
  });

  it('looks below when a changed line or the start of the hunk is above', () => {
    const afterChange = hunk({
      oldStart: 1,
      oldLines: 3,
      newStart: 1,
      newLines: 2,
      lines: ['-a', '+', ' d', '-o'],
    });
    const atStart = hunk({
      oldStart: 1,
      oldLines: 2,
      newStart: 1,
      newLines: 2,
      lines: ['+', ' d', '-o'],
    });

    expect(
      linesOf(sliceHunk(afterChange, owners({ 'base:1': 'A', 'head:1': 'K', 'base:3': 'O' }))),
    ).toEqual([
      ['A', ['-a']],
      ['K', ['+', ' d']],
      ['O', ['-o']],
    ]);
    expect(sliceHunk(atStart, owners({ 'head:1': 'K', 'base:2': 'O' }))).toEqual([
      {
        owner: 'K',
        hunk: hunk({ oldStart: 1, oldLines: 1, newStart: 1, newLines: 2, lines: ['+', ' d'] }),
      },
      {
        owner: 'O',
        hunk: hunk({ oldStart: 2, oldLines: 1, newStart: 2, newLines: 0, lines: ['-o'] }),
      },
    ]);
  });

  it('takes the unchanged blank lines between a blank piece and its nearest code', () => {
    const original = hunk({
      oldStart: 1,
      oldLines: 4,
      newStart: 1,
      newLines: 3,
      lines: ['-a', ' b', ' ', '+', '-o'],
    });

    expect(
      linesOf(sliceHunk(original, owners({ 'base:1': 'A', 'head:3': 'K', 'base:4': 'O' }))),
    ).toEqual([
      ['A', ['-a']],
      ['K', [' b', ' ', '+']],
      ['O', ['-o']],
    ]);
  });

  it('joins a blank piece to the changed code beside it, of either kind, when no unchanged code is in reach', () => {
    const afterRemoved = hunk({
      oldStart: 1,
      oldLines: 3,
      newStart: 1,
      newLines: 2,
      lines: [' s', '-g1', '-g2', '+'],
    });
    const beforeJsDoc = hunk({
      oldStart: 1,
      oldLines: 2,
      newStart: 1,
      newLines: 2,
      lines: ['-', '+/** Doc. */', ' export function f() {'],
    });
    const between = hunk({
      oldStart: 1,
      oldLines: 2,
      newStart: 1,
      newLines: 1,
      lines: ['-a1', '+', '-b1'],
    });

    expect(
      sliceHunk(afterRemoved, owners({ 'base:2': 'G', 'base:3': 'G', 'head:2': 'K' })),
    ).toEqual([{ owner: 'G', hunk: afterRemoved }]);
    expect(sliceHunk(beforeJsDoc, owners({ 'base:1': 'K', 'head:1': 'F' }))).toEqual([
      { owner: 'F', hunk: beforeJsDoc },
    ]);
    expect(
      linesOf(sliceHunk(between, owners({ 'base:1': 'A', 'head:1': 'K', 'base:2': 'B' }))),
    ).toEqual([
      ['A', ['-a1', '+']],
      ['B', ['-b1']],
    ]);
  });

  it('joins a blank piece to a blank neighbour that has already joined changed code', () => {
    const original = hunk({
      oldStart: 1,
      oldLines: 4,
      newStart: 1,
      newLines: 2,
      lines: [' s', '-g1', '-g2', '-  ', '+'],
    });

    expect(
      sliceHunk(original, owners({ 'base:2': 'G', 'base:3': 'G', 'base:4': 'K', 'head:2': 'K' })),
    ).toEqual([{ owner: 'G', hunk: original }]);
  });

  it('joins a blank piece to a blank neighbour that is shown with unchanged code', () => {
    const above = hunk({
      oldStart: 1,
      oldLines: 2,
      newStart: 1,
      newLines: 2,
      lines: [' b', '-  ', '+'],
    });
    const below = hunk({
      oldStart: 1,
      oldLines: 3,
      newStart: 1,
      newLines: 3,
      lines: ['+', ' ', '-  ', ' b'],
    });

    expect(linesOf(sliceHunk(above, owners({ 'base:2': 'K2', 'head:2': 'K1' })))).toEqual([
      ['K2', [' b', '-  ', '+']],
    ]);
    expect(linesOf(sliceHunk(below, owners({ 'head:1': 'K1', 'base:2': 'K2' })))).toEqual([
      ['K2', ['+', ' ', '-  ', ' b']],
    ]);
  });

  it('flags a missing newline on both pieces that show the last line', () => {
    const original = hunk({
      oldStart: 1,
      oldLines: 2,
      newStart: 1,
      newLines: 2,
      lines: ['+', ' y', '-p'],
      oldNoNewlineAtEnd: true,
      newNoNewlineAtEnd: true,
    });

    expect(sliceHunk(original, owners({ 'head:1': 'Q', 'base:2': 'P' }, { '1/2': 'P' }))).toEqual([
      {
        owner: 'Q',
        hunk: hunk({
          oldStart: 1,
          oldLines: 1,
          newStart: 1,
          newLines: 2,
          lines: ['+', ' y'],
          newNoNewlineAtEnd: true,
        }),
      },
      {
        owner: 'P',
        hunk: hunk({
          oldStart: 1,
          oldLines: 2,
          newStart: 2,
          newLines: 1,
          lines: [' y', '-p'],
          oldNoNewlineAtEnd: true,
          newNoNewlineAtEnd: true,
        }),
      },
    ]);
  });

  it('passes over an unchanged CRLF blank line when looking for code', () => {
    const original = hunk({
      oldStart: 1,
      oldLines: 3,
      newStart: 1,
      newLines: 3,
      lines: ['-q\r', ' a\r', ' \r', '+\r'],
    });
    const context = { '2/1': 'P', '3/2': 'P' };

    expect(linesOf(sliceHunk(original, owners({ 'base:1': 'P', 'head:3': 'Q' }, context)))).toEqual(
      [
        ['P', ['-q\r', ' a\r', ' \r']],
        ['Q', [' a\r', ' \r', '+\r']],
      ],
    );
  });

  it('leaves the slices of a hunk with no line of code as they are', () => {
    const original = hunk({
      oldStart: 1,
      oldLines: 1,
      newStart: 1,
      newLines: 2,
      lines: ['-', '+', '+ '],
    });

    expect(
      linesOf(sliceHunk(original, owners({ 'base:1': 'K1', 'head:1': 'K2', 'head:2': 'K2' }))),
    ).toEqual([
      ['K1', ['-']],
      ['K2', ['+', '+ ']],
    ]);
  });

  it('returns a hunk whose only changes are blank lines with one owner exactly as given', () => {
    const original = hunk({
      oldStart: 1,
      oldLines: 4,
      newStart: 1,
      newLines: 4,
      lines: [' a', '+', ' b', '-', ' c'],
    });

    expect(sliceHunk(original, owners({ 'head:2': 'F', 'base:3': 'F' }))).toEqual([
      { owner: 'F', hunk: original },
    ]);
  });

  it('slices blank lines with three owners so that each slice shows code', () => {
    const original = hunk({
      oldStart: 1,
      oldLines: 6,
      newStart: 1,
      newLines: 9,
      lines: [' m() {', '+', '   go();', ' }', '+', ' n() {', '+', '   stop();', ' }'],
    });
    const changed = { 'head:2': 'M', 'head:5': 'K', 'head:7': 'N' };
    const context = { '1/1': 'M', '2/3': 'M', '3/4': 'M', '4/6': 'N', '5/8': 'N', '6/9': 'N' };

    expect(linesOf(sliceHunk(original, owners(changed, context)))).toEqual([
      ['M', [' m() {', '+', '   go();', ' }']],
      ['K', [' }', '+']],
      ['N', [' n() {', '+', '   stop();', ' }']],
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
      'a mixed hunk with blank lines',
      {
        oldStart: 10,
        oldLines: 6,
        newStart: 20,
        newLines: 8,
        lines: [' a', '-b', '+', '+B', ' c', '-', '-d', '+D1', '+', '+D2', ' e'],
      },
    ],
    [
      'a blank piece widened above',
      {
        oldStart: 10,
        oldLines: 6,
        newStart: 20,
        newLines: 5,
        lines: [' a', '-b', ' x', '+', ' y', ' z', '-c'],
      },
    ],
    [
      'a blank piece widened below',
      {
        oldStart: 10,
        oldLines: 4,
        newStart: 19,
        newLines: 3,
        lines: [' a', '-b', '+', ' y', '-c'],
      },
    ],
    [
      'a blank piece joined to changed code of the other kind',
      {
        oldStart: 10,
        oldLines: 3,
        newStart: 21,
        newLines: 3,
        lines: ['-b', '+', ' ', '-c', '+D'],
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
