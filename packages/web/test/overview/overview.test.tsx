import { cleanup, screen, within } from '@testing-library/react';
import {
  FactKind,
  FileDiffStatus,
  MechanicalReason,
  UnresolvedReason,
  type Fact,
  type SetAsideFile,
  type SymbolId,
  type UnresolvedTestImport,
  type Walkthrough,
} from '@diffthread/core/types';
import { afterEach, describe, expect, it } from 'vitest';
import { reviewOf } from '../../src/model/review.js';
import { Overview } from '../../src/overview/overview.js';
import { itemsOf, partNamed, textOf } from '../helpers/page-text.js';
import { SHARED_PARTS } from '../helpers/parts.js';
import {
  REPO,
  fullStep,
  gap,
  hunkOf,
  modified,
  packageOf,
  removed,
  sharedStep,
  story,
  symbolAt,
  unchanged,
  useAt,
} from '../helpers/review-package.js';
import { showSection } from '../helpers/section-page.js';

const refund = symbolAt('src/refund.ts', 'RefundService.refund');
const settle = symbolAt('src/settle.ts', 'settle');
const between = symbolAt('src/between.ts', 'between');
const money = symbolAt('src/money.ts', 'Money');

const STORIES = [
  story(
    modified(refund, hunkOf('src/refund.ts', 12, 3)),
    fullStep(modified(settle, hunkOf('src/settle.ts', 1, 0)), 1),
    sharedStep(money, 1),
  ),
  story(removed(money, hunkOf('src/money.ts', 0, 8))),
];

const FACTS: Fact[] = [
  { kind: FactKind.callersNotUpdated, symbol: settle },
  {
    kind: FactKind.circularDependency,
    from: settle,
    to: refund,
    path: [refund, between, settle, refund],
  },
  { kind: FactKind.gap, symbol: refund },
  { kind: FactKind.gap, symbol: settle },
  { kind: FactKind.widelyUsed, symbol: refund, users: 7 },
  { kind: FactKind.widelyUsed, symbol: money, users: 3 },
];

afterEach(() => {
  cleanup();
});

const NO_CODE_REASONS = [
  { reason: MechanicalReason.formattingOnly },
  { reason: MechanicalReason.renameOrMove },
  { reason: MechanicalReason.config },
  { reason: MechanicalReason.lockfile },
];

const CODE_REASONS = [
  { reason: MechanicalReason.notInProject },
  { reason: MechanicalReason.outsideDeclarations },
  { reason: MechanicalReason.generated },
];

const UNNAMED: SetAsideFile = {
  repoId: REPO,
  filePath: 'src/card.html',
  status: FileDiffStatus.modified,
  hunks: [hunkOf('src/card.html', 2, 1)],
};

function show(parts: Partial<Walkthrough> = {}, setAside: SetAsideFile[] = []): HTMLElement {
  const context = { symbols: [unchanged(between, 12)], edges: [], frontier: [] };
  const review = reviewOf(packageOf({ context, ...parts }, { setAside }));

  return showSection(Overview, review);
}

function linksToMap(): HTMLElement[] {
  return screen
    .getAllByRole('link', { hidden: true })
    .filter((link) => link.getAttribute('href') === '#map');
}

function storyOf(...names: string[]): Walkthrough['stories'] {
  const [first = 'first', ...rest] = names;
  const at = (name: string): SymbolId => symbolAt('src/many.ts', name);

  return [story(modified(at(first)), ...rest.map((name) => fullStep(modified(at(name)), 1)))];
}

describe('overview: the change', () => {
  it('names the two refs and says how many pieces, stories and lines there are', () => {
    const page = show({ stories: STORIES });

    expect(textOf(screen.getByRole('heading', { level: 1 }))).toBe('feat/order-refunds');
    expect(textOf(page)).toContain('Compared with main as it was at commit aaaaaaaaaa');
    expect(textOf(page)).toContain(
      '3 pieces of code changed, in 2 stories. The stories add 13 lines and remove 11.',
    );
  });

  it('names the commit, the repository and the tsconfig that were analysed', () => {
    expect(textOf(show({ stories: STORIES }))).toContain(
      'Commit bbbbbbbbbb of repo, analysed with tsconfig.json.',
    );
  });

  it('names a pull request, what it is compared with and the project as the command does', () => {
    const { metadata } = packageOf().walkthrough;
    const page = show({
      metadata: {
        ...metadata,
        headRef: 'pull request #192',
        baseRef: 'origin/main',
        project: 'packages/web/tsconfig.json',
      },
    });

    expect(textOf(screen.getByRole('heading', { level: 1 }))).toBe('pull request #192');
    expect(textOf(page)).toContain('Compared with origin/main as it was at commit');
    expect(textOf(page)).toContain('analysed with packages/web/tsconfig.json.');
  });

  it('says one piece in one story, and one line, in the singular', () => {
    const page = show({ stories: [story(modified(refund, hunkOf('src/refund.ts', 1, 1)))] });

    expect(textOf(page)).toContain(
      '1 piece of code changed, in 1 story. The story adds 1 line and removes 1.',
    );
  });

  it('says so when no code changed, and when nothing changed at all', () => {
    const page = show({
      mechanicalChanges: [
        { repoId: REPO, filePath: 'package.json', reason: MechanicalReason.config },
      ],
    });

    expect(textOf(page)).toContain('No piece of code changed. What did change is set aside.');
    expect(textOf(partNamed('Stories, in reading order'))).toContain('There are no stories');
    cleanup();

    expect(textOf(show())).toContain('No piece of code changed. There is nothing to review.');
  });

  it.each(NO_CODE_REASONS)(
    'says that no code changed when all is set aside as $reason',
    (entry) => {
      const page = show({ mechanicalChanges: [{ repoId: REPO, filePath: 'some.ts', ...entry }] });

      expect(textOf(page)).toContain('No piece of code changed. What did change is set aside.');
    },
  );

  it.each(CODE_REASONS)(
    'does not say that no code changed when some is set aside as $reason',
    (entry) => {
      const page = show({
        mechanicalChanges: [
          { repoId: REPO, filePath: 'package.json', reason: MechanicalReason.config },
          { repoId: REPO, filePath: 'some.ts', ...entry },
        ],
      });

      expect(textOf(page)).toContain(
        'No story came out of this change. What did change is set aside.',
      );
      expect(textOf(page)).not.toContain('No piece of code changed');
    },
  );

  it('says that no code changed when all that did are documents outside the project', () => {
    const page = show({
      mechanicalChanges: [
        { repoId: REPO, filePath: 'README.md', reason: MechanicalReason.notInProject },
      ],
    });

    expect(textOf(page)).toContain('No piece of code changed. What did change is set aside.');
  });

  it('does not say that no code changed when only tests did, or lines the analysis couldn’t place', () => {
    const tests = show({ testChanges: [{ attached: false, repoId: REPO, filePath: 'a.test.ts' }] });

    expect(textOf(tests)).toContain('No story came out of this change.');
    cleanup();

    expect(textOf(show({}, [UNNAMED]))).toContain('No story came out of this change.');
  });

  it('does not say that no code changed when changed code fits in no story', () => {
    const page = show({ unclassifiedChanges: [modified(refund)] });

    expect(textOf(page)).toContain('The changed code fits in no story.');
    expect(textOf(page)).not.toContain('No piece of code changed');
  });
});

describe('overview: the warnings', () => {
  it('counts the pieces of each kind, says what it means and where each piece is', () => {
    show({ stories: STORIES, facts: FACTS });

    const callers = partNamed('Callers not updated 1');
    const gaps = partNamed('Gap 2');

    expect(textOf(callers)).toContain('some code that references it directly did not');
    expect(itemsOf(callers)).toEqual(['settle src/settle.ts:10, story 1']);
    expect(textOf(gaps)).toContain('the code alone doesn’t say what');
    expect(itemsOf(gaps)).toEqual([
      'RefundService.refund src/refund.ts:10, story 1',
      'settle src/settle.ts:10, story 1',
    ]);
  });

  it('counts a circular dependency once and writes it out, unchanged code included', () => {
    show({ stories: STORIES, facts: FACTS });

    const circles = partNamed('Circular dependency 1');
    const steps = within(circles).getAllByRole('listitem', { hidden: true }).slice(1);

    expect(textOf(circles)).toContain('ends up at itself again');
    expect(itemsOf(circles)).toHaveLength(1);
    expect(steps.map(textOf)).toEqual([
      'RefundService.refund src/refund.ts:10, story 1',
      'references between src/between.ts:12, unchanged code',
      'references settle src/settle.ts:10, story 1',
      'references RefundService.refund again',
    ]);
  });

  it('does not call code in a circle unchanged when its file changed and was set aside', () => {
    const { repoId, filePath } = between;

    show({
      stories: STORIES,
      facts: FACTS,
      mechanicalChanges: [{ repoId, filePath, reason: MechanicalReason.generated }],
    });

    expect(textOf(partNamed('Circular dependency 1'))).toContain(
      'references between src/between.ts:12, in a changed generated file',
    );
  });

  it('does not call code in a circle unchanged when it is only not in a story', () => {
    const generated = symbolAt('src/api.generated.ts', 'fetchOrder');

    show({
      stories: STORIES,
      facts: [
        {
          kind: FactKind.circularDependency,
          from: generated,
          to: refund,
          path: [refund, generated, refund],
        },
      ],
    });

    expect(textOf(partNamed('Circular dependency 1'))).toContain(
      'references fetchOrder src/api.generated.ts, not in a story',
    );
  });

  it('lists widely used code apart from the warnings, with its users, past ones for removed code', () => {
    show({ stories: STORIES, facts: FACTS });

    const used = partNamed('Widely used 2');

    expect(partNamed('Warnings').contains(used)).toBe(false);
    expect(partNamed('Also worth knowing').contains(used)).toBe(true);
    expect(itemsOf(used)).toEqual([
      'RefundService.refund src/refund.ts:10, story 1, referenced by 7 pieces of code',
      'Money src/money.ts:10 in the old code, story 2, was referenced by 3 pieces of code',
    ]);
  });

  it('lists the code that no changed test imports apart from the warnings, with what that doesn’t mean', () => {
    show({ stories: STORIES, facts: [{ kind: FactKind.noChangedTest, symbol: settle }] });

    const untested = partNamed('No changed test 1');

    expect(partNamed('Warnings').contains(untested)).toBe(false);
    expect(partNamed('Also worth knowing').contains(untested)).toBe(true);
    expect(itemsOf(untested)).toEqual(['settle src/settle.ts:10, story 1']);
    expect(textOf(untested)).toContain(
      'No test file that this change adds or modifies imports this code. Older tests may still cover it',
    );
    expect(textOf(untested)).toContain('Importing a class counts for all its methods.');
    expect(textOf(untested)).toContain(
      'Deleted tests don’t count. Removed code, templates, styles and the loose code of a file never have this mark.',
    );
    expect(textOf(untested)).toContain('Show only these on the map');
  });

  it('says that the mark for untested code is not given, and which imports are why, while one is lost', () => {
    show({
      stories: STORIES,
      unresolvedTestImports: [
        { repoId: REPO, filePath: 'src/a.test.ts', specifier: '@app/a' },
        { repoId: REPO, filePath: 'src/b.test.ts', specifier: 'import(name)' },
      ],
    });

    const untested = partNamed('No changed test: not given, as 2 imports couldn’t be followed');

    expect(textOf(untested)).toContain(
      'This mark is not given in this change. DiffThread couldn’t find out what 2 imports in changed tests bring in, and it could be any changed code:',
    );
    expect(itemsOf(untested)).toEqual(['@app/a in src/a.test.ts', 'import(name) in src/b.test.ts']);
    expect(textOf(untested)).not.toContain('None in this change.');
    expect(textOf(untested)).not.toContain('Show only these on the map');
  });

  it('lists an import that many tests have once', () => {
    const lost = (filePath: string, specifier: string): UnresolvedTestImport => ({
      repoId: REPO,
      filePath,
      specifier,
    });

    show({
      stories: STORIES,
      unresolvedTestImports: [
        lost('src/a.test.ts', '@app/a'),
        lost('src/a.test.ts', '@app/b'),
        lost('src/b.test.ts', '@app/a'),
        lost('src/c.test.ts', '@app/a'),
        lost('src/c.test.ts', '@app/c'),
        lost('src/d.test.ts', '@app/c'),
      ],
    });

    const untested = partNamed('No changed test: not given, as 3 imports couldn’t be followed');

    expect(itemsOf(untested)).toEqual([
      '@app/a in src/a.test.ts and 2 more tests',
      '@app/b in src/a.test.ts',
      '@app/c in src/c.test.ts and 1 more test',
    ]);
  });

  it('says it of one import', () => {
    show({
      stories: STORIES,
      unresolvedTestImports: [{ repoId: REPO, filePath: 'src/a.test.ts', specifier: '@app/a' }],
    });

    expect(
      textOf(partNamed('No changed test: not given, as 1 import couldn’t be followed')),
    ).toContain('couldn’t find out what an import in a changed test brings in, and');
  });

  it('says they are facts and not a verdict, what they can miss, and gives no score', () => {
    const page = show({ stories: STORIES, facts: FACTS });
    const warnings = textOf(partNamed('Warnings'));

    expect(warnings).toContain('These are facts from the code, not a verdict.');
    expect(warnings).toContain('Code without a warning can still have bugs.');
    expect(warnings).toContain('Circles and users past the limits of the analysis may be missing.');
    expect(textOf(page)).not.toMatch(/score|rating|grade|\d ?%/i);
  });

  it('says so when there are none, and still says what was looked for', () => {
    show({ stories: STORIES, facts: FACTS });
    expect(textOf(partNamed('Warnings'))).not.toContain('None of these were found');
    cleanup();

    show({ stories: STORIES, facts: FACTS.filter(({ kind }) => kind === FactKind.widelyUsed) });
    expect(textOf(partNamed('Warnings'))).toContain('None of these were found in this change.');
    cleanup();

    show({ stories: STORIES });
    expect(textOf(partNamed('Warnings'))).toContain('None of these were found in this change.');

    for (const title of [
      'Callers not updated 0',
      'Circular dependency 0',
      'Gap 0',
      'No changed test 0',
      'Widely used 0',
    ]) {
      expect(textOf(partNamed(title))).toContain('None in this change.');
    }
  });

  it('keeps every kind closed at first', () => {
    show({ stories: STORIES, facts: FACTS });

    expect(screen.getAllByRole('group').filter((group) => group.hasAttribute('open'))).toEqual([]);
  });
});

describe('overview: the stories', () => {
  function dotsIn(part: HTMLElement): HTMLElement[] {
    return [...part.querySelectorAll<HTMLElement>(SHARED_PARTS.dot)];
  }

  function storyItems(): HTMLElement[] {
    return within(partNamed('Stories, in reading order'))
      .getAllByRole('heading', { level: 3 })
      .map((heading) => {
        const item = heading.closest('li');

        if (item === null) {
          throw new Error('a story is not in the list');
        }

        return item;
      });
  }

  it('lists them in order, each with its first piece, its size and the stories it is tied to', () => {
    show({ stories: STORIES, facts: FACTS });

    const [first, second] = storyItems().map(textOf);

    expect(first).toContain('1 RefundService.refund src/refund.ts:10');
    expect(first).toContain('2 pieces of code, 13 lines added, 3 removed.');
    expect(first).toContain('Leads into story 2.');
    expect(first).not.toContain('referenced by');
    expect(second).toContain('2 Money src/money.ts:10 in the old code');
    expect(second).toContain('1 piece of code, 8 lines removed.');
    expect(second).toContain('Its code is referenced by story 1.');
    expect(second).not.toContain('Leads into');
  });

  it('says in words how many of its pieces have each kind of warning, and no other fact', () => {
    show({ stories: STORIES, facts: FACTS });

    const [first, second] = storyItems();
    const warnings = (item: HTMLElement | undefined): string[] =>
      item === undefined
        ? []
        : within(item)
            .queryAllByRole('list', { name: 'Warnings in this story' })
            .flatMap((list) => itemsOf(list));

    expect(warnings(first)).toEqual([
      'Callers not updated: 1 piece',
      'Circular dependency: 1 piece',
      'Gap: 2 pieces',
    ]);
    expect(warnings(second)).toEqual([]);
  });

  it('has a dot for each piece, with a ring and words for a warning', () => {
    show({ stories: STORIES, facts: [{ kind: FactKind.gap, symbol: settle }] });

    const [first] = storyItems();
    const pieces = within(first ?? document.body).getByRole('list', { name: 'Pieces of code' });

    expect(itemsOf(pieces)).toEqual(['RefundService.refund', 'settle, has a warning']);
    expect(dotsIn(pieces).map((dot) => dot.matches(SHARED_PARTS.ring))).toEqual([false, true]);
  });

  it('says of each dot whether its piece has a warning', () => {
    show({ stories: STORIES, facts: [{ kind: FactKind.gap, symbol: settle }] });

    const [first] = storyItems();
    const list = within(first ?? document.body).getByRole('list', { name: 'Pieces of code' });
    const pieces = within(list).getAllByRole('listitem');
    const saidOf = (piece: HTMLElement): (string | null)[] =>
      dotsIn(piece).map((dot) => dot.getAttribute('data-is-warned'));

    expect(pieces.map((piece) => [textOf(piece), saidOf(piece)])).toEqual([
      ['RefundService.refund', ['false']],
      ['settle, has a warning', ['true']],
    ]);
  });

  it('has a bigger dot for more changed lines, added or removed, up to a limit', () => {
    const lines = [0, 1, 20, 500, 5000];
    const changes = lines.map((count, index) =>
      modified(
        symbolAt('src/many.ts', `piece${String(index)}`),
        hunkOf('src/many.ts', index % 2 === 0 ? 0 : count, index % 2 === 0 ? count : 0),
      ),
    );
    const [first = modified(refund), ...rest] = changes;

    show({ stories: [story(first, ...rest.map((change) => fullStep(change, 1)))] });

    const sizes = dotsIn(screen.getByRole('list', { name: 'Pieces of code' })).map((dot) =>
      Number.parseFloat(dot.style.width),
    );

    expect(sizes).toHaveLength(lines.length);
    expect(sizes[0]).toBeGreaterThan(0);
    expect(sizes[1]).toBeGreaterThan(sizes[0] ?? 0);
    expect(sizes[2]).toBeGreaterThan(sizes[1] ?? 0);
    expect(sizes[3]).toBeGreaterThan(sizes[2] ?? 0);
    expect(sizes[4]).toBe(sizes[3]);
  });

  it('gives the names next to up to 8 dots, and only dots past that', () => {
    const names = Array.from({ length: 9 }, (_, index) => `piece${String(index)}`);

    show({ stories: storyOf(...names.slice(0, 8)) });
    expect(screen.getByRole('list', { name: 'Pieces of code' }).children).toHaveLength(8);
    cleanup();

    const last = symbolAt('src/many.ts', 'piece8');
    const page = show({
      stories: storyOf(...names),
      facts: [{ kind: FactKind.callersNotUpdated, symbol: last }],
    });
    const [item = page] = storyItems();

    expect(screen.queryByRole('list', { name: 'Pieces of code' })).toBeNull();
    expect(textOf(item)).not.toContain('piece8');
    expect(dotsIn(item).map((dot) => dot.matches(SHARED_PARTS.ring))).toEqual([
      ...Array.from({ length: 8 }, () => false),
      true,
    ]);
    expect(textOf(item)).toContain('9 pieces of code, no changed line of their own.');
  });

  it('says so when its only piece has no changed line of its own', () => {
    show({ stories: storyOf('piece') });

    expect(storyItems().map(textOf)[0]).toContain('1 piece of code, no changed line of its own.');
  });
});

describe('overview: to the map', () => {
  it('links to the map, to each kind of fact that was found, and to each story', () => {
    show({ stories: STORIES, facts: FACTS.filter(({ kind }) => kind !== FactKind.gap) });

    expect(linksToMap().map(textOf)).toEqual([
      'Open the map',
      'settle',
      'Show only these on the map',
      'RefundService.refund',
      'between',
      'settle',
      'Show only these on the map',
      'RefundService.refund',
      'Money',
      'Show only these on the map',
      'Story 1 RefundService.refund',
      'Story 2 Money',
    ]);

    for (const title of ['Callers not updated 1', 'Circular dependency 1', 'Widely used 2']) {
      expect(textOf(partNamed(title))).toContain('Show only these on the map');
    }
  });

  it('has no such links in a change without stories, which has no map', () => {
    show({ unclassifiedChanges: [modified(refund)], facts: FACTS });

    expect(textOf(partNamed('Callers not updated 1'))).toContain('settle');
    expect(linksToMap()).toEqual([]);
  });
});

describe('overview: what is not in the stories', () => {
  it('links to the gaps and the set-aside files, with how many there are', () => {
    show({
      stories: STORIES,
      edgeUses: [{ edge: gap(refund, 'x', UnresolvedReason.noSymbol), uses: [useAt(3)] }],
      testChanges: [{ attached: false, repoId: REPO, filePath: 'a.test.ts' }],
    });

    const links = within(partNamed('Not in the stories')).getAllByRole('link');

    expect(links.map((link) => [textOf(link), link.getAttribute('href')])).toEqual([
      ['Links DiffThread couldn’t follow 1', '#gaps'],
      ['Files set aside, such as tests and formatting 1', '#set-aside'],
    ]);
  });

  it('adds the limits on the run and the changes that fit nowhere when there are any', () => {
    const { metadata } = packageOf().walkthrough;

    show({
      metadata: { ...metadata, warnings: ['a', 'b'] },
      unclassifiedChanges: [modified(refund)],
    });

    const links = within(partNamed('Not in the stories')).getAllByRole('link');

    expect(links.map((link) => [textOf(link), link.getAttribute('href')])).toEqual([
      ['Links DiffThread couldn’t follow 0', '#gaps'],
      ['Limits on this run 2', '#gaps'],
      ['Changes that fit nowhere 1', '#gaps'],
      ['Files set aside, such as tests and formatting 0', '#set-aside'],
    ]);
  });

  it('adds the code files the analysis doesn’t cover and the files with lines it couldn’t place', () => {
    const files = ['a.ts', 'b.TSX', 'c.mjs', 'd.component.html', 'e.scss', 'README.md', 'logo.png'];

    show(
      {
        stories: STORIES,
        mechanicalChanges: files.map((filePath) => ({
          repoId: REPO,
          filePath,
          reason: MechanicalReason.notInProject,
        })),
      },
      [UNNAMED],
    );

    const links = within(partNamed('Not in the stories')).getAllByRole('link');

    expect(links.map((link) => [textOf(link), link.getAttribute('href')]).slice(1)).toEqual([
      ['Files set aside, such as tests and formatting 8', '#set-aside'],
      ['Code files the analysis doesn’t cover 5', '#set-aside'],
      ['Files with lines the analysis couldn’t place 1', '#set-aside'],
    ]);
  });
});
