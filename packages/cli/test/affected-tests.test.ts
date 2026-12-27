import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { configDefaults } from 'vitest/config';
import {
  changedFiles,
  packagesToTest,
  TESTS_FOR,
  testFilesOf,
  testSettings,
  type TestRules,
} from '../../../vitest.affected.js';
import { makeRepo, type TestRepo } from '../../vcs-git/test/helpers/make-repo.js';
import { ciFile, ciTestJob } from './helpers/ci-test-job.js';
import { packageNames, usesOf } from './helpers/package-uses.js';

const ROOT = path.resolve(import.meta.dirname, '../../..');
const EVERYTHING = undefined;
const FOLDERS = [...new Set(Object.keys(TESTS_FOR).map((start) => start.split('/')[0] ?? ''))];

const names = packageNames(ROOT);
const uses = names.flatMap((name) => usesOf(name, ROOT, FOLDERS));

function untested(rules: TestRules): string[] {
  const starts = Object.keys(rules);
  const startsIn = (folder: string): string[] =>
    [folder, ...starts].filter((start) => start === folder || start.startsWith(`${folder}/`));
  const isTested = (name: string, changed: string): boolean =>
    packagesToTest([changed], rules)?.includes(name) ?? true;

  const own = names.flatMap((name) =>
    startsIn(`packages/${name}`)
      .filter((changed) => !isTested(name, changed))
      .map((changed) => `${changed} is part of ${name}: run the tests of ${name} for it`),
  );
  const direct = uses.flatMap((use) =>
    startsIn(use.path)
      .filter((changed) => !isTested(use.package, changed))
      .map((changed) => `${use.file} uses ${changed}: run the tests of ${use.package} for it`),
  );
  const indirect = starts.flatMap((changed) =>
    uses
      .filter((use) =>
        names.some(
          (name) => `${use.path}/`.startsWith(`packages/${name}/`) && isTested(name, changed),
        ),
      )
      .filter((use) => !isTested(use.package, changed))
      .map((use) => `${use.package} uses ${use.path}, which ${changed} can affect`),
  );

  return [...new Set([...own, ...direct, ...indirect])];
}

describe('the tests that a pull request runs', () => {
  it.each([
    ['packages/web/src/app.tsx', ['cli', 'web']],
    ['packages/cli/src/index.ts', ['cli', 'web']],
    ['packages/core/src/analyze.ts', ['cli', 'core', 'web']],
    ['packages/vcs-git/src/index.ts', ['cli', 'core', 'vcs-git', 'web']],
    ['docs/designs/design-system.md', ['cli', 'web']],
  ])('are those of the packages that %s can affect', (changed, packages) => {
    expect(packagesToTest([changed])).toEqual(packages);
  });

  it('are those that any of the changed files can affect', () => {
    expect(
      packagesToTest(['docs/any.md', 'packages/web/index.html', 'packages/core/package.json']),
    ).toEqual(['cli', 'core', 'web']);
  });

  it('are none when only docs change that no test uses', () => {
    expect(packagesToTest(['docs/any.md', 'docs/designs/any.html'])).toEqual([]);
    expect(testFilesOf([])).toEqual([]);
  });

  it.each(['.changeset/any.md', '.claude/any.md', 'CLAUDE.md', 'CONTRIBUTING.md'])(
    'are none when only %s changes, and add nothing to those of other files',
    (changed) => {
      expect(packagesToTest([changed])).toEqual([]);
      expect(packagesToTest([changed, 'packages/web/a.ts'])).toEqual(['cli', 'web']);
    },
  );

  it.each([
    'README.md',
    'pnpm-lock.yaml',
    'vitest.config.js',
    'vitest.shards.ts',
    'vitest.affected.ts',
    '.github/workflows/ci.yml',
    'fixtures/simple/head/src/a.ts',
    'packages/new/src/index.ts',
    'docs-new/a.md',
    'Docs/a.md',
  ])('are all of them when %s changes, beside a file with a rule', (changed) => {
    expect(packagesToTest(['docs/any.md', changed, 'packages/web/a.ts'])).toBe(EVERYTHING);
  });

  it('are all of them when no changed file is known', () => {
    expect(packagesToTest([])).toBe(EVERYTHING);
    expect(testFilesOf(EVERYTHING)).toEqual(configDefaults.include);
  });

  it('are looked for in the folders of their packages only', () => {
    expect(testFilesOf(['cli', 'web'])).toEqual([
      ...configDefaults.include.map((pattern) => `packages/cli/${pattern}`),
      ...configDefaults.include.map((pattern) => `packages/web/${pattern}`),
    ]);
  });

  it('are those of every package that uses what changed', () => {
    expect(untested(TESTS_FOR)).toEqual([]);
  });

  it('are found to be too few when a package uses more than the rules say', () => {
    expect(untested({ ...TESTS_FOR, 'packages/cli/': ['cli'] })).toContain(
      'packages/web/test/helpers/finders.ts uses packages/cli/test: run the tests of web for it',
    );
    expect(untested({ ...TESTS_FOR, 'packages/vcs-git/': ['vcs-git', 'core'] })).toEqual(
      expect.arrayContaining([
        'packages/cli/package.json uses packages/vcs-git/: run the tests of cli for it',
        'web uses packages/core, which packages/vcs-git/ can affect',
      ]),
    );
    expect(untested({ ...TESTS_FOR, 'docs/designs/design-system.md': [] })).toContain(
      'packages/web/test/helpers/page-styles.ts uses docs/designs/design-system.md: run the tests of web for it',
    );
  });

  it('are at least those of the changed package itself', () => {
    expect(untested({ ...TESTS_FOR, 'packages/core/': ['cli', 'web'] })).toContain(
      'packages/core/ is part of core: run the tests of core for it',
    );
  });

  it('are those of packages that are there, and hold this check when there are any', () => {
    const chosen = Object.values(TESTS_FOR).filter((packages) => packages.length > 0);

    expect(names).toEqual(expect.arrayContaining(chosen.flat()));
    expect(chosen.filter((packages) => !packages.includes('cli'))).toEqual([]);
  });

  it('are chosen in CI for a pull request only, from the commit that merges it', () => {
    const testJob = ciTestJob();

    expect(testJob).toMatch(
      /^ {4}env:\n {6}ONLY_AFFECTED_TESTS: \$\{\{ github\.event_name == 'pull_request' \}\}$/mu,
    );
    expect(testJob).toMatch(/uses: actions\/checkout@v4\n {8}with:\n {10}fetch-depth: 2\n/u);
    expect(testJob).not.toMatch(/^ *ref:/mu);
  });

  it('are all run to the end on main, where a newer run stops an older one of a pull request only', () => {
    expect(ciFile()).toMatch(
      /^concurrency:\n {2}group: ci-\$\{\{ github\.ref \}\}\n {2}cancel-in-progress: \$\{\{ github\.event_name == 'pull_request' \}\}$/mu,
    );
  });
});

describe('a package', () => {
  let root: string;

  function write(file: string, text: string): void {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), text);
  }

  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), 'package-uses-'));
    write('packages/a/package.json', '{ "name": "a" }');
    write('packages/b/package.json', '{ "name": "@made-up/b" }');
    write('docs/guide/one.md', 'one');
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true, maxRetries: 5 });
  });

  it.each([
    ["import { b } from '@made-up/b';", 'packages/b'],
    ["import { b } from '@made-up/b/types';", 'packages/b'],
    ["import { b } from '../../b/src/b.js';", 'packages/b'],
    ["read('packages/b/package.json');", 'packages/b/package.json'],
    ["path.join(ROOT, 'packages', 'b');", 'packages'],
    ["read('docs/guide/one.md');", 'docs/guide/one.md'],
    ["path.join(ROOT, 'docs', 'guide');", 'docs'],
    ["path.resolve(HERE, '..', '..', '..', 'docs');", 'docs'],
    ['read(`${ROOT}/docs/guide/one.md`);', 'docs/guide/one.md'],
    ['read(`${ROOT}docs/guide/one.md`);', 'docs/guide/one.md'],
    ['read(`docs/guide/${name}.md`);', 'docs/guide'],
    ['read(`../../../docs/guide/${name}.md`);', 'docs/guide'],
  ])('uses what it names in %s', (code, used) => {
    write('packages/a/test/a.test.ts', code);

    expect(usesOf('a', root, ['docs', 'packages'])).toEqual([
      { package: 'a', file: 'packages/a/test/a.test.ts', path: used },
    ]);
  });

  it.each([
    ["read('.notes/one.md');", '.notes/one.md'],
    ["path.join(ROOT, '.notes');", '.notes'],
    ["read('../../../GUIDE.md');", 'GUIDE.md'],
    ["path.join(ROOT, 'GUIDE.md');", 'GUIDE.md'],
  ])('uses a hidden folder or a file at the root that it names in %s', (code, used) => {
    write('.notes/one.md', 'one');
    write('GUIDE.md', 'guide');
    write('packages/a/test/a.test.ts', code);

    expect(usesOf('a', root, ['.notes', 'GUIDE.md'])).toEqual([
      { package: 'a', file: 'packages/a/test/a.test.ts', path: used },
    ]);
  });

  it('uses nothing by naming itself, a path that is not there, or something in its build', () => {
    write('packages/a/test/a.test.ts', "read('docs/no.md', '../src/a.js', 'packages/a', './b');");
    write('packages/a/dist/a.js', "read('docs/guide/one.md');");
    write('packages/a/node_modules/c/c.js', "read('docs/guide/one.md');");

    expect(usesOf('a', root, ['docs', 'packages'])).toEqual([]);
  });
});

describe('the changed files', () => {
  let made: TestRepo;
  let repo: string;

  async function mergeOf(change: () => Promise<void>): Promise<void> {
    await made.git('switch', '--create', 'change');
    await change();
    await made.git('switch', 'main');
    await made.write('packages/vcs-git/only-on-main.ts', 'export {};\n');
    await made.commit('on main');
    await made.git('merge', '--no-ff', '--no-edit', 'change');
  }

  beforeEach(async () => {
    made = await makeRepo();
    repo = made.dir;
    await made.write('packages/core/a file é.ts', 'export const a = 1;\n');
    await made.commit('first');
  });

  afterEach(async () => {
    await made.cleanup();
  });

  it('are those of the pull request, with both places of a moved file', async () => {
    await mergeOf(async () => {
      await made.write('docs/b.md', 'b\n');
      await made.commit('second');
      mkdirSync(path.join(repo, 'packages/web'));
      renameSync(
        path.join(repo, 'packages/core/a file é.ts'),
        path.join(repo, 'packages/web/a file é.ts'),
      );
      await made.commit('third');
    });

    expect(changedFiles(repo)).toEqual([
      'docs/b.md',
      'packages/core/a file é.ts',
      'packages/web/a file é.ts',
    ]);
  });

  it('are not known on a commit that merges nothing', async () => {
    await made.write('docs/b.md', 'b\n');
    await made.commit('second');

    expect(changedFiles(repo)).toEqual([]);
  });

  it('are not known where there is no repo', () => {
    rmSync(path.join(repo, '.git'), { recursive: true, maxRetries: 5 });

    expect(changedFiles(repo)).toEqual([]);
  });

  it('stop the run when git itself does not work', () => {
    expect(() => changedFiles(path.join(repo, 'not-there'))).toThrow();
  });

  it.each([
    ['packages/web/a.ts', testFilesOf(['cli', 'web']), false],
    ['docs/b.md', [], true],
    ['README.md', configDefaults.include, false],
  ])('choose the tests of a pull request into main: %s', async (file, include, passWithNoTests) => {
    await mergeOf(async () => {
      await made.write(file, 'changed\n');
      await made.commit('second');
    });

    expect(testSettings(repo, { ONLY_AFFECTED_TESTS: 'true', GITHUB_BASE_REF: 'main' })).toEqual({
      include,
      passWithNoTests,
    });
  });

  it.each([
    {},
    { ONLY_AFFECTED_TESTS: 'false', GITHUB_BASE_REF: 'main' },
    { ONLY_AFFECTED_TESTS: 'true' },
    { ONLY_AFFECTED_TESTS: 'true', GITHUB_BASE_REF: 'another-branch' },
  ])('choose nothing for any other run: %j', async (env) => {
    await mergeOf(async () => {
      await made.write('docs/b.md', 'b\n');
      await made.commit('second');
    });

    expect(testSettings(repo, env)).toEqual({
      include: configDefaults.include,
      passWithNoTests: false,
    });
  });
});
