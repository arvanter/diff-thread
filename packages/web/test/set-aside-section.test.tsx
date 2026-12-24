import { cleanup, render, screen } from '@testing-library/react';
import {
  FileDiffStatus,
  LeftOutReason,
  MechanicalReason,
  type SetAsideFile,
  type Walkthrough,
} from '@diffthread/core/types';
import { createRef } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { reviewOf } from '../src/model/review.js';
import { SetAsideSection } from '../src/set-aside-section.js';
import { itemsOf, partNamed, textOf } from './helpers/page-text.js';
import { REPO, hunkOf, modified, packageOf, story, symbolAt } from './helpers/review-package.js';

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

function show(parts: Partial<Walkthrough> = {}, setAside: SetAsideFile[] = []): HTMLElement {
  const review = reviewOf(packageOf(parts, { setAside }));

  render(<SetAsideSection review={review} headingRef={createRef()} />);

  return screen.getByRole('main');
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
