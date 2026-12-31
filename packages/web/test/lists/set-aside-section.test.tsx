import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import {
  FileDiffStatus,
  LeftOutReason,
  MechanicalReason,
  type FileCode,
  type SetAsideFile,
  type Walkthrough,
} from '@diffthread/core/types';
import { afterEach, describe, expect, it } from 'vitest';
import { reviewOf } from '../../src/model/review.js';
import { SetAsideSection } from '../../src/lists/set-aside-section.js';
import { markedFile } from '../helpers/marked-file.js';
import { itemsOf, partNamed, textOf } from '../helpers/page-text.js';
import { REPO, hunkOf, modified, packageOf, story, symbolAt } from '../helpers/review-package.js';
import { showSection } from '../helpers/section-page.js';
import { cells, heads } from '../helpers/shown-code.js';

const pay = symbolAt('src/pay.ts', 'pay');

const REASONS = [
  {
    reason: MechanicalReason.outsideDeclarations,
    title: 'Imports and other lines around the code',
  },
  { reason: MechanicalReason.formattingOnly, title: 'Formatting only' },
  { reason: MechanicalReason.renameOrMove, title: 'Renamed or moved' },
  { reason: MechanicalReason.config, title: 'Configuration' },
  { reason: MechanicalReason.lockfile, title: 'Lockfiles' },
  { reason: MechanicalReason.generated, title: 'Generated files' },
  { reason: MechanicalReason.notInProject, title: 'Not in this project' },
];

afterEach(() => {
  cleanup();
});

function show(
  parts: Partial<Walkthrough> = {},
  setAside: SetAsideFile[] = [],
  sources: FileCode[] = [],
): HTMLElement {
  return showSection(SetAsideSection, reviewOf(packageOf(parts, { setAside, sources })));
}

function file(filePath: string, added: number, removed: number): SetAsideFile {
  const hunks = added + removed === 0 ? [] : [hunkOf(filePath, added, removed)];

  return { repoId: REPO, filePath, status: FileDiffStatus.modified, hunks };
}

describe('set-aside section', () => {
  it.each(REASONS)(
    'has a closed group "$title" with its files and what it means',
    ({ reason, title }) => {
      show({ mechanicalChanges: [{ repoId: REPO, filePath: 'some.file', reason }] }, [
        file('some.file', 4, 2),
      ]);

      const group = partNamed(`${title} 1`);

      expect(group.hasAttribute('open')).toBe(false);
      expect(group.querySelector('p')?.textContent.length).toBeGreaterThan(20);
      expect(itemsOf(group)).toEqual(['some.file 4 lines added, 2 removed']);
    },
  );

  it('says which changed code a test file tests, or that it tests none', () => {
    show(
      {
        stories: [story(modified(pay))],
        testChanges: [
          { attached: true, repoId: REPO, filePath: 'pay.test.ts', exercisesSymbol: pay },
          {
            attached: true,
            repoId: REPO,
            filePath: 'pay.test.ts',
            exercisesSymbol: symbolAt('src/a.ts', '<module>'),
          },
          { attached: false, repoId: REPO, filePath: 'other.test.ts' },
        ],
      },
      [file('other.test.ts', 0, 9), file('pay.test.ts', 1, 0)],
    );

    expect(itemsOf(partNamed('Tests 2'))).toEqual([
      'pay.test.ts 1 line added Tests pay (story 1), top-level code of a.ts.',
      'other.test.ts 9 lines removed Tests no changed code.',
    ]);
  });

  it('gives the place too of tested code whose name another one has as well', () => {
    const attached = { attached: true as const, repoId: REPO, filePath: 'all.test.ts' };

    show(
      {
        testChanges: [
          symbolAt('src/a.ts', 'default'),
          pay,
          symbolAt('src/b.ts', 'default'),
          symbolAt('src/a/index.ts', '<module>'),
          symbolAt('src/b/index.ts', '<module>'),
        ].map((exercisesSymbol) => ({ ...attached, exercisesSymbol })),
      },
      [file('all.test.ts', 1, 0)],
    );

    expect(itemsOf(partNamed('Tests 1'))).toEqual([
      'all.test.ts 1 line added Tests default src/a.ts, pay, default src/b.ts, ' +
        'top-level code of index.ts src/a/index.ts, top-level code of index.ts src/b/index.ts.',
    ]);
  });

  it('gives both paths of a renamed file', () => {
    const renamed = { repoId: REPO, filePath: 'src/new.ts', oldFilePath: 'src/old.ts' };

    show({ mechanicalChanges: [{ ...renamed, reason: MechanicalReason.renameOrMove }] }, [
      { ...file('src/new.ts', 0, 0), oldFilePath: 'src/old.ts' },
    ]);

    expect(itemsOf(partNamed('Renamed or moved 1'))).toEqual([
      'src/new.ts was src/old.ts no changed line',
    ]);
  });

  it('says in which stories the rest of a file is', () => {
    const hunk = hunkOf('src/pay.ts', 1, 1);

    show({
      stories: [story(modified(pay)), story(modified(symbolAt('src/pay.ts', 'other')))],
      mechanicalChanges: [
        {
          repoId: REPO,
          filePath: 'src/pay.ts',
          reason: MechanicalReason.outsideDeclarations,
          hunks: [hunk],
        },
      ],
    });

    expect(itemsOf(partNamed('Imports and other lines around the code 1'))).toEqual([
      'src/pay.ts 1 line added, 1 removed The rest of this file is in stories 1 and 2.',
    ]);
  });

  it('lists the lines that are shown nowhere else first, and says why they can be there', () => {
    const page = show(
      {
        mechanicalChanges: [
          { repoId: REPO, filePath: 'src/card.ts', reason: MechanicalReason.renameOrMove },
        ],
      },
      [file('src/card.html', 2, 1)],
    );
    const [first] = page.querySelectorAll('details');
    const group = partNamed('Changed lines no story shows 1');

    expect(first).toBe(group);
    expect(textOf(group)).toContain('the template or styles of a component');
    expect(itemsOf(group)).toEqual(['src/card.html 2 lines added, 1 removed']);
  });

  it('says so when the lines of a file are not counted', () => {
    show(
      {
        mechanicalChanges: [
          { repoId: REPO, filePath: 'big.ts', reason: MechanicalReason.generated },
        ],
      },
      [
        {
          repoId: REPO,
          filePath: 'big.ts',
          status: FileDiffStatus.modified,
          leftOut: LeftOutReason.tooLarge,
        },
      ],
    );

    expect(itemsOf(partNamed('Generated files 1'))).toEqual(['big.ts lines not counted']);
  });

  it('says so when nothing is set aside', () => {
    const page = show();

    expect(textOf(page)).toContain('Nothing is set aside.');
    expect(page.querySelectorAll('details')).toHaveLength(0);
  });
});

describe('set-aside section: the lines of a file', () => {
  const testFile = markedFile('src/pay.test.ts', [
    ' // 1',
    ' // 2',
    ' // 3',
    ' // 4',
    '-expect(pay()).toBe(1);',
    '+expect(pay()).toBe(2);',
    ' // 6',
  ]);
  const testChanges = ['src/pay.test.ts', 'src/refund.test.ts'].map((filePath) => ({
    attached: false as const,
    repoId: REPO,
    filePath,
  }));
  const testDiffs = [
    { ...file('src/pay.test.ts', 0, 0), hunks: [testFile.hunk(1)] },
    file('src/refund.test.ts', 1, 1),
  ];

  const button = (name: string): HTMLElement => screen.getByRole('button', { name });

  /** Opens the group too, as nobody can see into a closed one. */
  function open(group: string, name: string): HTMLElement {
    partNamed(group).setAttribute('open', '');
    fireEvent.click(button(name));

    const item = button(name).closest('li');

    if (item === null) {
      throw new Error(`${name} is in no list`);
    }

    return item;
  }

  it('open below it, with a few lines around them, and close again', () => {
    show({ testChanges }, testDiffs);

    const item = open('Tests 2', 'src/pay.test.ts');

    expect(button('src/pay.test.ts').getAttribute('aria-expanded')).toBe('true');
    expect(button('src/refund.test.ts').getAttribute('aria-expanded')).toBe('false');
    expect(within(item).getByRole('note').textContent).toBe(
      'Only the lines that changed are here, with a few lines around them.',
    );
    expect(cells(within(item).getByRole('table')).filter((row) => row.length > 1)).toEqual([
      ['2', '2', '', '// 2'],
      ['3', '3', '', '// 3'],
      ['4', '4', '', '// 4'],
      ['5', '', '−removed', 'expect(pay()).toBe(1);'],
      ['', '5', '+added', 'expect(pay()).toBe(2);'],
      ['6', '6', '', '// 6'],
    ]);

    open('Tests 2', 'src/pay.test.ts');

    expect(button('src/pay.test.ts').getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('table')).toBeNull();
  });

  const oneSided = [
    { what: 'added', diff: file('src/pay.test.ts', 2, 0) },
    { what: 'removed', diff: file('src/pay.test.ts', 0, 2) },
  ];

  it.each(oneSided)('open as well when all of them were $what', ({ diff }) => {
    show({ testChanges }, [diff, file('src/refund.test.ts', 1, 1)]);

    const item = open('Tests 2', 'src/pay.test.ts');

    expect(cells(within(item).getByRole('table')).filter((row) => row.length > 1)).toHaveLength(2);
  });

  it('are those of its group, up to the whole file when that is in the package', () => {
    const code = markedFile('src/pay.ts', [
      '-import {a} from "./a";',
      '+import { a } from "./a";',
      ' ',
      ' function pay() {',
      '-  return 1;',
      '+  return 2;',
      ' }',
      ...Array.from({ length: 30 }, (_, index) => ` // ${String(index)}`),
      '-  // the end',
      '+// the end',
    ]);

    show(
      {
        stories: [story(modified(pay, code.hunk(4, 5)))],
        mechanicalChanges: [
          {
            repoId: REPO,
            filePath: 'src/pay.ts',
            reason: MechanicalReason.formattingOnly,
            hunks: [code.hunk(0, 1), code.hunk(37, 38)],
          },
        ],
      },
      [],
      [code.source],
    );
    open('Formatting only 1', 'src/pay.ts');

    const rows = (): string[] => cells().map((row) => row.at(-1) ?? '');

    expect(rows().slice(0, 7)).toEqual([
      'import {a} from "./a";',
      'import { a } from "./a";',
      '',
      'function pay() {',
      'Changed in pay, story 1',
      'return 1;',
      '29 lines not shown, 1 of them changed. Show 20 after old line 4 Show 20 before line 33 Show all 29, from line 4 to line 32',
    ]);
    expect(screen.queryByRole('button', { name: 'pay' })).toBeNull();

    fireEvent.click(button('Show the whole file'));

    expect(cells().filter((row) => row.length > 1)).toHaveLength(39);
  });

  const reasons = [
    {
      why: 'it was only renamed',
      entry: { oldFilePath: 'was.ts', status: FileDiffStatus.renamed, hunks: [] },
      words: 'The path of this file changed, and none of its lines.',
    },
    {
      why: 'it is new and empty',
      entry: { status: FileDiffStatus.added, hunks: [] },
      words: 'This is an empty file.',
    },
    {
      why: 'it was empty',
      entry: { status: FileDiffStatus.deleted, hunks: [] },
      words: 'This is an empty file.',
    },
    {
      why: 'only its mode changed',
      entry: { status: FileDiffStatus.modified, hunks: [] },
      words:
        'No line of this file changed, only something about the file itself, such as whether it can be run.',
    },
    {
      why: 'it is not text',
      entry: { status: FileDiffStatus.modified, leftOut: LeftOutReason.binary },
      words: 'The lines that changed were left out, because they are not text.',
    },
    {
      why: 'it is too large',
      entry: { status: FileDiffStatus.added, leftOut: LeftOutReason.tooLarge },
      words: 'The lines that changed were left out, because they are larger than 1 MB.',
    },
  ];

  it.each(reasons)('are not there when $why, and it says so', ({ entry, words }) => {
    const filePath = 'some.file';

    show(
      { mechanicalChanges: [{ repoId: REPO, filePath, reason: MechanicalReason.notInProject }] },
      [{ repoId: REPO, filePath, ...entry }],
    );

    const item = open('Not in this project 1', filePath);

    expect(within(item).getAllByRole('note').map(textOf)).toEqual([words]);
    expect(within(item).queryByRole('table')).toBeNull();
  });

  it('are not there when only the mode of a file changed, also when its text is there', () => {
    const { outsideDeclarations: reason } = MechanicalReason;
    const code = markedFile('src/run.ts', [' run();']);

    show(
      { mechanicalChanges: [{ repoId: REPO, filePath: 'src/run.ts', reason, hunks: [] }] },
      [],
      [code.source],
    );

    const item = open('Imports and other lines around the code 1', 'src/run.ts');

    expect(within(item).getAllByRole('note').map(textOf)).toEqual([
      'No line of this file changed, only something about the file itself, such as whether it can be run.',
    ]);
  });

  it('are not there for a file whose diff has no lines, which the package lists nowhere else', () => {
    const { outsideDeclarations: reason } = MechanicalReason;

    show({ mechanicalChanges: [{ repoId: REPO, filePath: 'src/empty.ts', reason, hunks: [] }] });

    const item = open('Imports and other lines around the code 1', 'src/empty.ts');

    expect(within(item).getAllByRole('note').map(textOf)).toEqual([
      'No line of this file changed: it is empty, or only something about the file itself changed, such as whether it can be run.',
    ]);
  });

  it('are not there for a test that is listed for another file, such as its template', () => {
    show({ testChanges: [{ attached: false, repoId: REPO, filePath: 'src/page.spec.ts' }] });

    const item = open('Tests 1', 'src/page.spec.ts');

    expect(within(item).getAllByRole('note').map(textOf)).toEqual([
      'No line of this file changed. A file that it references did, such as a template, or only something about the file itself, such as whether it can be run.',
    ]);
  });

  it('are not known when they were left out, also when the text of the file is there', () => {
    const { generated: reason } = MechanicalReason;
    const same = Array.from({ length: 30 }, (_, index) => ` // ${String(index)}`);
    const code = markedFile('src/api.ts', ['-old();', '+now();', ...same]);
    const leftOut = { status: FileDiffStatus.modified, leftOut: LeftOutReason.tooLarge };

    show(
      { mechanicalChanges: [{ repoId: REPO, filePath: 'src/api.ts', reason }] },
      [{ repoId: REPO, filePath: 'src/api.ts', ...leftOut }],
      [code.source],
    );

    const item = open('Generated files 1', 'src/api.ts');

    expect(textOf(within(item).getByRole('note'))).toBe(
      'Which lines changed isn’t known: the list of them was left out, because it is larger than 1 MB. A line without a sign can have changed too.',
    );
    expect(textOf(item)).not.toContain('belong to this code');
    expect(button('Show the whole file')).toBeDefined();
  });

  it('are next to each other once that was picked, in the next file as well', () => {
    show({ testChanges }, testDiffs);

    const first = open('Tests 2', 'src/pay.test.ts');

    expect(within(first).getByRole('button', { name: 'One column', pressed: true })).toBeDefined();
    fireEvent.click(within(first).getByRole('button', { name: 'Side by side' }));
    expect(heads()).toHaveLength(6);

    open('Tests 2', 'src/refund.test.ts');

    expect(heads()).toHaveLength(12);
  });
});
