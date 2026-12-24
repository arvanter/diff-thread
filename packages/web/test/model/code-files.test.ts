import {
  FileDiffStatus,
  LeftOutReason,
  MechanicalReason,
  Side,
  type DiffHunk,
  type FileCode,
  type MechanicalChange,
  type ReviewPackage,
  type SideCode,
  type Walkthrough,
} from '@diffthread/core/types';
import { describe, expect, it } from 'vitest';
import { codeFiles, type CodeFile, type CodeFiles } from '../../src/model/code-files.js';
import type { CodeRow } from '../../src/model/code-rows.js';
import { LimitKind } from '../../src/model/file-limits.js';
import { LineEnd } from '../../src/model/line-ends.js';
import { reviewOf } from '../../src/model/review.js';
import { SetAsideKind } from '../../src/model/set-aside.js';
import { markedFile } from '../helpers/marked-file.js';
import {
  REPO,
  fullStep,
  hunkOf,
  modified,
  packageOf,
  story,
  symbolAt,
} from '../helpers/review-package.js';

const FILE = 'src/pay.ts';
const pay = symbolAt(FILE, 'pay');
const refund = symbolAt(FILE, 'refund');

type Parts = Partial<Walkthrough>;
type Rest = Partial<Omit<ReviewPackage, 'walkthrough'>>;

function filesOf(parts: Parts, rest: Rest = {}): CodeFiles {
  const reviewPackage = packageOf(parts, rest);

  return codeFiles(reviewPackage, reviewOf(reviewPackage));
}

function listed(files: CodeFiles, filePath = FILE): CodeFile {
  const file = files.listedAs({ repoId: REPO, filePath });

  if (file === undefined) {
    throw new Error(`no code for ${filePath}`);
  }

  return file;
}

/** A file whose changed lines are all of one piece. */
function fileWith(source: FileCode, ...hunks: DiffHunk[]): CodeFile {
  return listed(filesOf({ stories: [story(modified(pay, ...hunks))] }, { sources: [source] }));
}

/** Each row as a diff would show it, between its numbers on both sides. */
function lines({ rows }: CodeFile): string[] {
  return rows.map(({ base, head, text, owner }) => {
    const marker = head === undefined ? '-' : '+';

    return `${String(base ?? '')}|${String(head ?? '')}|${owner === undefined ? ' ' : marker}${text}`;
  });
}

function owners({ rows }: CodeFile): CodeRow['owner'][] {
  return rows.map(({ owner }) => owner);
}

function setAside(filePath: string, rest: { hunks: DiffHunk[] } | { leftOut: LeftOutReason }) {
  return { repoId: REPO, filePath, status: FileDiffStatus.modified, ...rest };
}

function mechanical(
  reason: MechanicalReason,
  extra: Partial<MechanicalChange> = {},
): MechanicalChange {
  return { repoId: REPO, filePath: FILE, reason, ...extra };
}

describe('the lines of a file', () => {
  it('are both sides in one list, removed lines before added ones, with their numbers on each side', () => {
    const { source, hunk } = markedFile(FILE, [' a', '-b', '-c', '+B', ' d', '+e', ' f']);

    expect(lines(fileWith(source, hunk(1, 5)))).toEqual([
      '1|1| a',
      '2||-b',
      '3||-c',
      '|2|+B',
      '4|3| d',
      '|4|+e',
      '5|5| f',
    ]);
  });

  it('start and end with a change', () => {
    const { source, hunk } = markedFile(FILE, ['+a', ' b', '-c']);

    expect(lines(fileWith(source, hunk()))).toEqual(['|1|+a', '1|2| b', '2||-c']);
  });

  it.each([
    { status: 'new', marked: ['+a', '+b'], shown: ['|1|+a', '|2|+b'] },
    { status: 'deleted', marked: ['-a', '-b'], shown: ['1||-a', '2||-b'] },
  ])('are all changed in a $status file', ({ marked, shown }) => {
    const { source, hunk } = markedFile(FILE, marked);

    expect(lines(fileWith(source, hunk()))).toEqual(shown);
  });

  it('are the old ones and then the new ones where a file was put in the place of a deleted one', () => {
    const { source, hunk } = markedFile(FILE, ['-a', '-b', '+c']);

    expect(lines(fileWith(source, hunk(0, 1), hunk(2)))).toEqual(['1||-a', '2||-b', '|1|+c']);
  });

  it('are there for a file that didn’t change', () => {
    const { source } = markedFile(FILE, [' a', ' b']);

    expect(lines(listed(filesOf({}, { sources: [source] })))).toEqual(['1|1| a', '2|2| b']);
  });

  it('end only where git ends them, so other line breaks stay in their line', () => {
    const { source, hunk } = markedFile(FILE, [' a\rb', '+c\u2028d\u2029e\ff\vg', ' ', ' ']);

    expect(lines(fileWith(source, hunk(1, 1)))).toEqual([
      '1|1| a\rb',
      '|2|+c\u2028d\u2029e\ff\vg',
      '2|3| ',
      '3|4| ',
    ]);
  });

  it('have the byte-order mark of a changed line, which the text of a file leaves out', () => {
    const { source } = markedFile(FILE, ['-a', '+a', ' b']);
    const gone = markedFile(FILE, ['-\uFEFFa', '+a']).hunk();
    const came = markedFile(FILE, ['-a', '+\uFEFFa']).hunk();

    expect(lines(fileWith(source, gone))).toEqual(['1||-\uFEFFa', '|1|+a', '2|2| b']);
    expect(lines(fileWith(source, came))).toEqual(['1||-a', '|1|+\uFEFFa', '2|2| b']);
  });

  it('are looked up by side and number', () => {
    const { source, hunk } = markedFile(FILE, [' a', '-b', '+B', ' c']);
    const file = fileWith(source, hunk(1, 2));

    expect([2, 3, 4].map((line) => file.rowAt(Side.base, line))).toEqual([1, 3, undefined]);
    expect([2, 3, 4].map((line) => file.rowAt(Side.head, line))).toEqual([2, 3, undefined]);
  });
});

describe('a file', () => {
  it('is found by its path on each side, and by the path the change lists it under', () => {
    const renamed = markedFile(FILE, [' a', '+b'], { oldFilePath: 'src/old.ts' });
    const files = filesOf(
      { stories: [story(modified(pay, renamed.hunk(1)))] },
      { sources: [renamed.source] },
    );
    const file = listed(files);

    expect(files.at({ repoId: REPO, filePath: 'src/old.ts' }, Side.base)).toBe(file);
    expect(files.at({ repoId: REPO, filePath: FILE }, Side.head)).toBe(file);
    expect(files.at({ repoId: REPO, filePath: FILE }, Side.base)).toBeUndefined();
    expect(files.at({ repoId: 'other', filePath: FILE }, Side.head)).toBeUndefined();
    expect(files.listedAs({ repoId: REPO, filePath: 'src/old.ts' })).toBeUndefined();
    expect(file).toMatchObject({ filePath: FILE, oldFilePath: 'src/old.ts' });
    expect(fileWith(markedFile(FILE, [' a']).source)).not.toHaveProperty('oldFilePath');
    expect(lines(file)).toEqual(['1|1| a', '|2|+b']);
  });

  it('is not mixed up with a new file at the old path of a renamed one', () => {
    const renamed = markedFile(FILE, [' a'], { oldFilePath: 'src/old.ts' });
    const added = markedFile('src/old.ts', ['+z']);
    const files = filesOf(
      { stories: [story(modified(symbolAt('src/old.ts', 'z'), added.hunk()))] },
      { sources: [added.source, renamed.source] },
    );

    expect(lines(listed(files, 'src/old.ts'))).toEqual(['|1|+z']);
    expect(files.at({ repoId: REPO, filePath: 'src/old.ts' }, Side.base)).toBe(listed(files));
  });
});

describe('a changed line', () => {
  it('is of the piece, the group or the change that fits nowhere that lists it', () => {
    const { source, hunk } = markedFile(FILE, ['+import', '+pay', '+refund', '+lost', ' end']);
    const reviewPackage = packageOf(
      {
        stories: [story(modified(pay, hunk(1, 1)), fullStep(modified(refund, hunk(2, 2)), 1))],
        mechanicalChanges: [
          mechanical(MechanicalReason.outsideDeclarations, { hunks: [hunk(0, 0)] }),
        ],
        unclassifiedChanges: [modified(symbolAt(FILE, 'lost'), hunk(3, 3))],
      },
      { sources: [source] },
    );
    const review = reviewOf(reviewPackage);
    const file = listed(codeFiles(reviewPackage, review));

    expect(owners(file)).toEqual([
      SetAsideKind.outsideDeclarations,
      review.stories[0]?.pieces[0],
      review.stories[0]?.pieces[1],
      review.unplaced[0],
      undefined,
    ]);
    expect(owners(file)[1]).toBe(review.stories[0]?.first);
  });

  it('of the story’s piece stays its own when the whole diff of the file is set aside too', () => {
    const { source, hunk } = markedFile(FILE, ['+pay', ' a', '+import', '+lost']);
    const reviewPackage = packageOf(
      {
        stories: [story(modified(pay, hunk(0, 0)))],
        mechanicalChanges: [mechanical(MechanicalReason.formattingOnly, { hunks: [hunk(2, 2)] })],
      },
      { sources: [source], setAside: [setAside(FILE, { hunks: [hunk()] })] },
    );
    const review = reviewOf(reviewPackage);

    expect(owners(listed(codeFiles(reviewPackage, review)))).toEqual([
      review.stories[0]?.first,
      undefined,
      SetAsideKind.formattingOnly,
      SetAsideKind.unnamed,
    ]);
  });

  it.each([
    { parts: {}, kind: SetAsideKind.unnamed },
    {
      parts: { testChanges: [{ attached: false, repoId: REPO, filePath: FILE }] },
      kind: SetAsideKind.tests,
    },
    ...[
      MechanicalReason.config,
      MechanicalReason.generated,
      MechanicalReason.lockfile,
      MechanicalReason.renameOrMove,
    ].map((reason) => ({ parts: { mechanicalChanges: [mechanical(reason)] }, kind: reason })),
  ] satisfies { parts: Parts; kind: SetAsideKind }[])(
    'that only the set-aside diff has is of the group its file is in: $kind',
    ({ parts, kind }) => {
      const { hunk } = markedFile(FILE, [' a', '+b']);

      expect(
        owners(listed(filesOf(parts, { setAside: [setAside(FILE, { hunks: [hunk()] })] }))),
      ).toEqual([undefined, kind]);
    },
  );
});

describe('the end of a line', () => {
  function endsOf({ rows }: CodeFile): (CodeRow['end'] | string)[] {
    return rows.map(({ end, text }) => end ?? text);
  }

  function fileOf(base: string, head: string, hunk: Partial<DiffHunk>): CodeFile {
    return fileWith(
      { repoId: REPO, base: { filePath: FILE, text: base }, head: { filePath: FILE, text: head } },
      { ...hunkOf(FILE, 0, 0), ...hunk },
    );
  }

  it('is left out where every line has a carriage return', () => {
    const { source, hunk } = markedFile(FILE, [' a', '-b', '+c'], { lineEnd: '\r\n' });

    expect(lines(fileWith(source, hunk(1)))).toEqual(['1|1| a', '2||-b', '|2|+c']);
    expect(endsOf(fileWith(source, hunk(1)))).toEqual(['a', 'b', 'c']);
  });

  it('is part of the text where only some lines have a carriage return', () => {
    const { source, hunk } = markedFile(FILE, [' a\r', '+b', ' c\r']);

    expect(lines(fileWith(source, hunk(1, 1)))).toEqual(['1|1| a\r', '|2|+b', '2|3| c\r']);
  });

  it('is told where nothing else of the line changed', () => {
    const { source, hunk } = markedFile(FILE, ['-a', '-b', '-c', '+a\r', '+x\r', '+c\r']);

    expect(endsOf(fileWith(source, hunk()))).toEqual([
      'a',
      'b',
      'c',
      { before: LineEnd.unix, now: LineEnd.windows },
      'x\r',
      { before: LineEnd.unix, now: LineEnd.windows },
    ]);
  });

  it('is not told for a line that is there on both sides with the same end, or in another change', () => {
    const moved = markedFile(FILE, ['-a', '-b', '-e', '+b', '+a', ' c', '+e\r', ' d\r']);

    expect(endsOf(fileWith(moved.source, moved.hunk()))).toEqual([
      'a',
      'b',
      'e',
      'b',
      'a',
      'c',
      'e\r',
      'd\r',
    ]);
  });

  it('is told for each of several equal lines', () => {
    const { source, hunk } = markedFile(FILE, ['-}\r', '-}', '+}', '+}\r']);

    expect(endsOf(fileWith(source, hunk()))).toEqual([
      '}\r',
      '}',
      { before: LineEnd.windows, now: LineEnd.unix },
      { before: LineEnd.unix, now: LineEnd.windows },
    ]);
  });

  it('is not told where a line is there more often on one side, so that it can’t be known which one it was', () => {
    const { source, hunk } = markedFile(FILE, ['-}', '+}\r', '+}']);

    expect(endsOf(fileWith(source, hunk()))).toEqual(['}', '}\r', '}']);
  });

  it('is not told across lines that are not in the package', () => {
    const { hunk } = markedFile(FILE, ['-a', ' b', ' c', '+a\r']);
    const leftOut = { filePath: FILE, leftOut: LeftOutReason.tooLarge };
    const file = fileWith({ repoId: REPO, base: leftOut, head: leftOut }, hunk(0, 0), hunk(3, 3));

    expect(file.rows.map(({ skipped }) => skipped)).toEqual([undefined, 2]);
    expect(endsOf(file)).toEqual(['a', 'a\r']);
  });

  const converted = [' a', '-b', '+c', ' d'];

  it.each([
    { sides: 'both sides', isOneSided: false, shown: ['1|1| a', '2||-b', '|2|+c', '3|3| d'] },
    { sides: 'one side', isOneSided: true, shown: ['|1| a', '2||-b', '|2|+c', '|3| d'] },
  ])(
    'is not part of the text where only the files on disk have carriage returns: $sides',
    ({ isOneSided, shown }) => {
      const { source } = markedFile(FILE, converted, { lineEnd: '\r\n' });
      const without = { filePath: FILE, leftOut: LeftOutReason.tooLarge };
      const file = fileWith(
        { ...source, ...(isOneSided ? { base: without } : {}) },
        markedFile(FILE, converted).hunk(1, 2),
      );

      expect(lines(file)).toEqual(shown);
    },
  );

  it('is found again when lines were added before the one whose end changed', () => {
    const file = fileOf('{\n}', '{\n  a\n}\n', {
      oldStart: 2,
      oldLines: 1,
      newStart: 2,
      newLines: 2,
      lines: ['-}', '+  a', '+}'],
      oldNoNewlineAtEnd: true,
    });

    expect(endsOf(file)).toEqual([
      '{',
      { now: LineEnd.none },
      '  a',
      { before: LineEnd.none, now: LineEnd.unix },
    ]);
  });

  it('is told where a changed last line has none, and not where the line didn’t change', () => {
    const changed = { oldStart: 1, oldLines: 1, newStart: 1, newLines: 1 };

    expect(endsOf(fileOf('a\nz', 'b\nz', { ...changed, lines: ['-a', '+b'] }))).toEqual([
      'a',
      'b',
      'z',
    ]);
    expect(
      endsOf(
        fileOf('a', 'b', {
          ...changed,
          lines: ['-a', '+b'],
          oldNoNewlineAtEnd: true,
          newNoNewlineAtEnd: true,
        }),
      ),
    ).toEqual([{ now: LineEnd.none }, { now: LineEnd.none }]);
  });

  it('keeps a carriage return that ends the file without a line feed', () => {
    const file = fileOf('a\r\nb\r', 'a\r\nb\r', {});

    expect(lines(file)).toEqual(['1|1| a', '2|2| b\r']);
  });
});

describe('a file whose text is not in the package', () => {
  const { source, hunk } = markedFile(FILE, [
    ...Array.from({ length: 9 }, (_, index) => ` line ${String(index + 1)}`),
    '-old',
    '+new',
    ' line 11',
    ' line 12',
    ' line 13',
    '+last',
  ]);

  function leftOut(...sides: Side[]): FileCode {
    const codeOn = (side: Side): SideCode | undefined =>
      sides.includes(side) ? { filePath: FILE, leftOut: LeftOutReason.tooLarge } : source[side];
    const [base, head] = [codeOn(Side.base), codeOn(Side.head)];

    return { repoId: REPO, ...(base && { base }), ...(head && { head }) };
  }

  it('has its changed lines, how many lines are between them, and why', () => {
    const file = fileWith(leftOut(Side.base, Side.head), hunk(9, 11), hunk(14));

    expect(lines(file)).toEqual(['10||-old', '|10|+new', '11|11| line 11', '|14|+last']);
    expect(file.rows.map(({ skipped }) => skipped)).toEqual([9, undefined, undefined, 2]);
    expect(file.limits).toEqual([
      { kind: LimitKind.oldText, reason: LeftOutReason.tooLarge },
      { kind: LimitKind.newText, reason: LeftOutReason.tooLarge },
    ]);
  });

  it('has removed lines after the line they came after', () => {
    const removed = markedFile(FILE, [' a', ' b', '-c', '-d', ' e']);
    const file = fileWith(
      { ...removed.source, base: { filePath: FILE, leftOut: LeftOutReason.tooLarge } },
      removed.hunk(2, 3),
    );

    expect(lines(file)).toEqual(['|1| a', '|2| b', '3||-c', '4||-d', '|3| e']);
  });

  it.each([
    { flag: 'oldNoNewlineAtEnd', ends: [LineEnd.none, undefined] },
    { flag: 'newNoNewlineAtEnd', ends: [undefined, LineEnd.none] },
  ])('has a last line without a line end where its diff says so: $flag', ({ flag, ends }) => {
    const { hunk: changed } = markedFile(FILE, [' a', '-b', '+c']);
    const hunks = [{ ...changed(), [flag]: true }];
    const { rows } = listed(filesOf({}, { setAside: [setAside(FILE, { hunks })] }));

    expect(rows.slice(1).map(({ end }) => end?.now)).toEqual(ends);
  });

  it('has a line that two hunks show once', () => {
    const file = fileWith(leftOut(Side.base, Side.head), hunk(8, 11), hunk(10, 12));

    expect(lines(file)).toEqual([
      '9|9| line 9',
      '10||-old',
      '|10|+new',
      '11|11| line 11',
      '12|12| line 12',
    ]);
  });

  it.each([
    { side: Side.base, kind: LimitKind.oldText, first: '|1| line 1', last: '|14|+last' },
    { side: Side.head, kind: LimitKind.newText, first: '1|| line 1', last: '|14|+last' },
  ])('on one side has all of the other: $side', ({ side, kind, first, last }) => {
    const file = fileWith(leftOut(side), hunk(9, 10), hunk(14));

    expect(file.rows).toHaveLength(15);
    expect(lines(file).at(0)).toBe(first);
    expect(lines(file).at(-1)).toBe(last);
    expect(lines(file).slice(9, 11)).toEqual(['10||-old', '|10|+new']);
    expect(file.rows.filter(({ skipped }) => skipped !== undefined)).toEqual([]);
    expect(file.limits).toEqual([{ kind, reason: LeftOutReason.tooLarge }]);
  });

  it('has only the diff when it is a set-aside file, or one with changed lines in no piece', () => {
    const hunks = [hunk(9, 10)];
    const diff = { kind: LimitKind.onlyDiff };
    const found = [
      filesOf({}, { setAside: [setAside(FILE, { hunks })] }),
      filesOf({ mechanicalChanges: [mechanical(MechanicalReason.notInProject, { hunks })] }),
    ].map((files) => listed(files));

    for (const file of found) {
      expect(lines(file)).toEqual(['10||-old', '|10|+new']);
      expect(file.limits).toEqual([diff]);
    }
  });

  it.each([
    { what: 'new', marker: '+' },
    { what: 'deleted', marker: '-' },
  ])('is all there when it is $what and not in the project', ({ marker }) => {
    const { hunk: changed } = markedFile(FILE, [`${marker}a`, `${marker}b`, `${marker}c`]);
    const hunks = [changed()];
    const file = listed(
      filesOf({ mechanicalChanges: [mechanical(MechanicalReason.notInProject, { hunks })] }),
    );

    expect(file.rows).toHaveLength(3);
    expect(file.limits).toEqual([]);
    expect(file.mayGoOn).toBe(false);
  });

  it('is not taken for a new one when a line was added at its top', () => {
    const { hunk: changed } = markedFile(FILE, ['+import "./a";', ' pay();']);
    const hunks = [changed(0, 0)];
    const file = listed(
      filesOf({ mechanicalChanges: [mechanical(MechanicalReason.outsideDeclarations, { hunks })] }),
    );

    expect(file.limits).toEqual([{ kind: LimitKind.onlyDiff }]);
    expect(file.mayGoOn).toBe(true);
  });

  it('ends where its diff says that the last line has no line break', () => {
    const { hunk: changed } = markedFile(FILE, [' a', ' b', '+c']);
    const hunks = [{ ...changed(1), newNoNewlineAtEnd: true }];
    const file = listed(filesOf({}, { setAside: [setAside(FILE, { hunks })] }));

    expect(file.limits).toEqual([{ kind: LimitKind.onlyDiff }]);
    expect(file.mayGoOn).toBe(false);
  });

  it('has nothing but the reason, or its old path, when that is all the package has', () => {
    const file = { repoId: REPO, filePath: FILE };
    const files = [
      { ...file, status: FileDiffStatus.added, leftOut: LeftOutReason.binary },
      { ...file, status: FileDiffStatus.renamed, oldFilePath: 'src/old.ts', hunks: [] },
    ].map((entry) => listed(filesOf({}, { setAside: [entry] })));

    expect(files.map(({ rows }) => rows)).toEqual([[], []]);
    expect(files.map(({ limits }) => limits)).toEqual([
      [{ kind: LimitKind.changedLines, reason: LeftOutReason.binary }],
      [{ kind: LimitKind.onlyDiff }],
    ]);
    expect(files.map(({ oldFilePath }) => oldFilePath)).toEqual([undefined, 'src/old.ts']);
  });

  it('may go on after its last line when the package has neither side whole', () => {
    const mayGoOn = (...sides: Side[]): boolean =>
      fileWith(leftOut(...sides), hunk(9, 11), hunk(14)).mayGoOn;

    expect(mayGoOn()).toBe(false);
    expect(mayGoOn(Side.base)).toBe(false);
    expect(mayGoOn(Side.head)).toBe(false);
    expect(mayGoOn(Side.base, Side.head)).toBe(true);
  });

  it.each([
    { status: FileDiffStatus.added, mayGoOn: false },
    { status: FileDiffStatus.deleted, mayGoOn: false },
    { status: FileDiffStatus.modified, mayGoOn: true },
    { status: FileDiffStatus.renamed, mayGoOn: true },
  ])('is whole in its diff only when it is new or deleted: $status', ({ status, mayGoOn }) => {
    const entry = { ...setAside(FILE, { hunks: [hunk(14)] }), status };

    expect(listed(filesOf({}, { setAside: [entry] })).mayGoOn).toBe(mayGoOn);
  });

  it('may go on when the package has only some of its lines, or no diff of it', () => {
    const hunks = [hunk(14)];
    const partly = mechanical(MechanicalReason.outsideDeclarations, { hunks });
    const entry = {
      repoId: REPO,
      filePath: FILE,
      status: FileDiffStatus.added,
      leftOut: LeftOutReason.tooLarge,
    };

    expect(listed(filesOf({ mechanicalChanges: [partly] })).mayGoOn).toBe(true);
    expect(listed(filesOf({ mechanicalChanges: [partly] }, { setAside: [entry] })).mayGoOn).toBe(
      true,
    );
  });

  it('is not there when nothing in the package is about it', () => {
    expect(filesOf({}).listedAs({ repoId: REPO, filePath: FILE })).toBeUndefined();
  });
});

describe('a file of which it isn’t known what changed', () => {
  const { source, hunk } = markedFile(FILE, [' a', '-b', '+B', ' c', '-d', '+D']);

  it('has its new text, no line called unchanged on both sides, and the changes that are known', () => {
    const files = filesOf(
      { stories: [story(modified(pay, hunk(1, 2)))] },
      {
        sources: [source],
        setAside: [setAside(FILE, { leftOut: LeftOutReason.tooLarge })],
      },
    );
    const file = listed(files);

    expect(lines(file)).toEqual(['|1| a', '2||-b', '|2|+B', '|3| c', '|4| D']);
    expect(file.limits).toEqual([{ kind: LimitKind.changedLines, reason: LeftOutReason.tooLarge }]);
  });

  it('is treated the same way when its two texts don’t fit the changed lines', () => {
    const file = fileWith(source, hunk(1, 2));

    expect(lines(file)).toEqual(['|1| a', '2||-b', '|2|+B', '|3| c', '|4| D']);
    expect(file.limits).toEqual([{ kind: LimitKind.mismatch }]);
  });

  it.each([
    {
      name: 'the new code has a line more',
      text: [' a', '+b'],
      diff: [' a'],
      shown: ['1|1| a', '|2| b'],
    },
    { name: 'the old code has a line more', text: ['-a', ' b'], diff: [' b'], shown: ['1|1| b'] },
    {
      name: 'the diff adds a line past the end',
      text: [' a'],
      diff: [' a', '+b'],
      shown: ['1|1| a', '|2|+b'],
    },
    {
      name: 'the diff removes a line past the end',
      text: [' a', '+b'],
      diff: [' a', '-x', '+b'],
      shown: ['1|1| a', '2||-x', '|2|+b'],
    },
  ])('is told apart from one that fits when $name', ({ text, diff, shown }) => {
    const file = fileWith(markedFile(FILE, text).source, markedFile(FILE, diff).hunk());

    expect(file.limits).toEqual([{ kind: LimitKind.mismatch }]);
    expect(lines(file)).toEqual(shown);
  });
});

describe('the files of a package', () => {
  it('are worked out once', () => {
    const { source } = markedFile(FILE, [' a']);
    const files = filesOf({}, { sources: [source] });

    expect(listed(files)).toBe(listed(files));
    expect(files.at({ repoId: REPO, filePath: FILE }, Side.base)).toBe(listed(files));
  });
});
