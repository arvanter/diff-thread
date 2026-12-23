import {
  FileDiffStatus,
  LeftOutReason,
  MechanicalReason,
  type DiffHunk,
  type MechanicalChange,
  type SetAsideFile,
  type TestChange,
} from '@diffthread/core/types';
import { describe, expect, it } from 'vitest';
import {
  SetAsideKind,
  countSetAsideFiles,
  setAsideGroups,
  type SetAsideEntry,
  type SetAsideGroup,
} from '../../src/model/set-aside.js';
import { storiesOf } from '../../src/model/stories.js';
import {
  REPO,
  fullStep,
  hunkOf,
  modified,
  packageOf,
  story,
  symbolAt,
} from '../helpers/review-package.js';

const CODE = 'src/a.ts';

function groups(...parts: Parameters<typeof packageOf>): SetAsideGroup[] {
  const reviewPackage = packageOf(...parts);

  return setAsideGroups(reviewPackage, storiesOf(reviewPackage.walkthrough.stories));
}

function mechanical(
  reason: MechanicalReason,
  filePath: string,
  extra: Partial<MechanicalChange> = {},
): MechanicalChange {
  return { repoId: REPO, filePath, reason, ...extra };
}

function setAside(filePath: string, ...hunks: DiffHunk[]): SetAsideFile {
  return { repoId: REPO, filePath, status: FileDiffStatus.modified, hunks };
}

function leftOut(filePath: string, reason: LeftOutReason): SetAsideFile {
  return { repoId: REPO, filePath, status: FileDiffStatus.modified, leftOut: reason };
}

function testOf(filePath: string, name?: string): TestChange {
  return name === undefined
    ? { attached: false, repoId: REPO, filePath }
    : { attached: true, repoId: REPO, filePath, exercisesSymbol: symbolAt(CODE, name) };
}

function hunkAt(line: number, hunk: DiffHunk): DiffHunk {
  return { ...hunk, oldStart: line, newStart: line };
}

function paths(found: readonly SetAsideGroup[]): [SetAsideKind, string[]][] {
  return found.map(({ kind, entries }) => [kind, entries.map(({ filePath }) => filePath)]);
}

function entriesOf(found: readonly SetAsideGroup[], kind: SetAsideKind): SetAsideEntry[] {
  return found.find((group) => group.kind === kind)?.entries ?? [];
}

describe('setAsideGroups', () => {
  it('has one group per kind that occurs, in a fixed order, the lines only the package holds first', () => {
    const reasons = Object.values(MechanicalReason);
    const found = groups(
      {
        mechanicalChanges: reasons.map((reason) => mechanical(reason, `${reason}.ts`)),
        testChanges: [testOf('a.test.ts')],
      },
      { setAside: [setAside('only-here.html', hunkOf('only-here.html', 1, 0))] },
    );

    expect(paths(found)).toEqual([
      [SetAsideKind.unnamed, ['only-here.html']],
      [SetAsideKind.tests, ['a.test.ts']],
      [SetAsideKind.outsideDeclarations, ['outside-declarations.ts']],
      [SetAsideKind.formattingOnly, ['formatting-only.ts']],
      [SetAsideKind.renameOrMove, ['rename-or-move.ts']],
      [SetAsideKind.config, ['config.ts']],
      [SetAsideKind.lockfile, ['lockfile.ts']],
      [SetAsideKind.generated, ['generated.ts']],
      [SetAsideKind.notInProject, ['not-in-project.ts']],
    ]);
    expect(groups()).toEqual([]);
  });

  it('counts the lines an entry lists, not those of the whole file', () => {
    const found = groups(
      {
        mechanicalChanges: [
          mechanical(MechanicalReason.formattingOnly, CODE, {
            hunks: [hunkOf(CODE, 2, 1), hunkOf(CODE, 1, 0)],
          }),
        ],
      },
      { setAside: [setAside(CODE, hunkOf(CODE, 9, 9))] },
    );

    expect(entriesOf(found, SetAsideKind.formattingOnly).map(({ lines }) => lines)).toEqual([
      { added: 3, removed: 1 },
    ]);
  });

  it('takes the lines of a whole file and of a test from the package, over every file at that path', () => {
    const found = groups(
      {
        mechanicalChanges: [mechanical(MechanicalReason.lockfile, 'pnpm-lock.yaml')],
        testChanges: [testOf('a.test.ts')],
      },
      {
        setAside: [
          setAside('a.test.ts', hunkOf('a.test.ts', 0, 4)),
          setAside('a.test.ts', hunkOf('a.test.ts', 6, 0)),
          setAside('pnpm-lock.yaml', hunkOf('pnpm-lock.yaml', 40, 12)),
        ],
      },
    );

    expect(found.flatMap(({ entries }) => entries.map(({ lines }) => lines))).toEqual([
      { added: 6, removed: 4 },
      { added: 40, removed: 12 },
    ]);
  });

  it('gives no line count when the package left the content out, and none changed when there was none', () => {
    const found = groups(
      {
        mechanicalChanges: [
          mechanical(MechanicalReason.notInProject, 'empty.txt', { hunks: [] }),
          mechanical(MechanicalReason.notInProject, 'logo.png', { hunks: [] }),
          mechanical(MechanicalReason.generated, 'big.ts'),
          mechanical(MechanicalReason.renameOrMove, 'src/new.ts', { oldFilePath: 'src/old.ts' }),
        ],
        testChanges: [testOf('latin.test.ts')],
      },
      {
        setAside: [
          leftOut('big.ts', LeftOutReason.tooLarge),
          leftOut('latin.test.ts', LeftOutReason.notUtf8),
          leftOut('logo.png', LeftOutReason.binary),
          setAside('src/new.ts'),
        ],
      },
    );

    expect(
      found.flatMap(({ entries }) =>
        entries.map(({ filePath, oldFilePath, lines }) => [filePath, oldFilePath, lines]),
      ),
    ).toEqual([
      ['latin.test.ts', undefined, undefined],
      ['src/new.ts', 'src/old.ts', { added: 0, removed: 0 }],
      ['big.ts', undefined, undefined],
      ['empty.txt', undefined, { added: 0, removed: 0 }],
      ['logo.png', undefined, undefined],
    ]);
  });

  it('lists a test file once, with every piece of code it tests, and the old path of a renamed one', () => {
    const found = groups(
      {
        stories: [story(modified(symbolAt(CODE, 'pay')))],
        testChanges: [
          testOf('a.test.ts', 'pay'),
          testOf('a.test.ts', 'refund'),
          testOf('b.test.ts'),
        ],
      },
      { setAside: [{ ...setAside('b.test.ts'), oldFilePath: 'old.test.ts' }] },
    );

    expect(
      entriesOf(found, SetAsideKind.tests).map(({ filePath, oldFilePath, tests }) => [
        filePath,
        oldFilePath,
        tests?.map(({ symbol, piece }) => [symbol.qualifiedName, piece?.storyNumber]),
      ]),
    ).toEqual([
      [
        'a.test.ts',
        undefined,
        [
          ['pay', 1],
          ['refund', undefined],
        ],
      ],
      ['b.test.ts', 'old.test.ts', []],
    ]);
  });

  it('says in which stories the rest of a file is, through its hunks or, without any, its own file', () => {
    const found = groups({
      stories: [
        story(
          modified(symbolAt('src/page.ts', 'Page.<template>'), hunkOf(CODE, 1, 0)),
          fullStep(modified(symbolAt(CODE, 'twin')), 1),
        ),
        story(modified(symbolAt('src/b.ts', 'other'), hunkOf('src/b.ts', 1, 0))),
        story(modified(symbolAt(CODE, 'pay'))),
      ],
      mechanicalChanges: [
        mechanical(MechanicalReason.outsideDeclarations, CODE, { hunks: [hunkOf(CODE, 1, 1)] }),
        mechanical(MechanicalReason.outsideDeclarations, 'src/page.ts', { hunks: [] }),
      ],
    });

    expect(
      found.flatMap(({ entries }) =>
        entries.map(({ filePath, storyNumbers }) => [filePath, storyNumbers]),
      ),
    ).toEqual([
      [CODE, [1, 3]],
      ['src/page.ts', []],
    ]);
  });

  it('keeps a file apart, with just the lines that no story and no other group holds', () => {
    const found = groups(
      {
        stories: [
          story(modified(symbolAt('src/page.ts', 'Page'), hunkAt(10, hunkOf('src/a.html', 2, 1)))),
        ],
        mechanicalChanges: [
          mechanical(MechanicalReason.formattingOnly, 'src/a.html', {
            hunks: [hunkAt(20, hunkOf('src/a.html', 1, 1))],
          }),
          mechanical(MechanicalReason.formattingOnly, 'src/b.html', {
            hunks: [hunkAt(30, hunkOf('src/b.html', 3, 5))],
          }),
        ],
      },
      {
        setAside: [
          {
            ...setAside(
              'src/a.html',
              hunkAt(10, hunkOf('src/a.html', 2, 1)),
              hunkAt(20, hunkOf('src/a.html', 1, 1)),
              hunkAt(30, hunkOf('src/a.html', 3, 5)),
            ),
            oldFilePath: 'src/old.html',
          },
          leftOut('src/c.html', LeftOutReason.tooLarge),
        ],
      },
    );

    expect(entriesOf(found, SetAsideKind.unnamed)).toEqual([
      {
        filePath: 'src/a.html',
        oldFilePath: 'src/old.html',
        lines: { added: 3, removed: 5 },
        storyNumbers: [1],
      },
      { filePath: 'src/c.html', storyNumbers: [] },
    ]);
  });

  it('does not keep a file apart that another entry stands for as a whole', () => {
    const files = ['package.json', 'logo.png', 'a.test.ts'];
    const found = groups(
      {
        mechanicalChanges: [
          mechanical(MechanicalReason.config, 'package.json'),
          mechanical(MechanicalReason.notInProject, 'logo.png', { hunks: [] }),
        ],
        testChanges: [testOf('a.test.ts')],
      },
      { setAside: files.map((file) => setAside(file, hunkOf(file, 1, 1))) },
    );

    expect(found.map(({ kind }) => kind)).toEqual([
      SetAsideKind.tests,
      SetAsideKind.config,
      SetAsideKind.notInProject,
    ]);
  });
});

describe('countSetAsideFiles', () => {
  it('counts a file that is in two groups once', () => {
    const found = groups({
      mechanicalChanges: [
        mechanical(MechanicalReason.formattingOnly, CODE, { hunks: [] }),
        mechanical(MechanicalReason.outsideDeclarations, CODE, { hunks: [] }),
        mechanical(MechanicalReason.config, 'package.json'),
      ],
    });

    expect(countSetAsideFiles(found)).toBe(2);
  });
});
