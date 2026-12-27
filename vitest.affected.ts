import { execFileSync } from 'node:child_process';
import process from 'node:process';
import { configDefaults } from 'vitest/config';

export type TestRules = Readonly<Record<string, readonly string[]>>;

/** The packages whose tests a changed path can affect, by how the path starts: the longest start wins. */
export const TESTS_FOR: TestRules = {
  '.changeset/': [],
  '.claude/': [],
  'CLAUDE.md': [],
  'CONTRIBUTING.md': [],
  'docs/': [],
  'docs/designs/design-system.md': ['cli', 'web'],
  'packages/cli/': ['cli', 'web'],
  'packages/core/': ['cli', 'core', 'web'],
  'packages/vcs-git/': ['cli', 'core', 'vcs-git', 'web'],
  'packages/web/': ['cli', 'web'],
};

function git(root: string, ...args: string[]): string {
  return execFileSync('git', args, {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'ignore'],
  });
}

function isMerge(root: string): boolean {
  try {
    git(root, 'rev-parse', '--verify', 'HEAD^2');

    return true;
  } catch (error) {
    if (error instanceof Error && 'status' in error && typeof error.status === 'number') {
      return false;
    }

    throw error;
  }
}

/**
 * What the merge commit of a pull request changes, or nothing when HEAD isn't one.
 * Throws when git itself fails: a shard that chose on its own would leave tests out.
 */
export function changedFiles(root: string): string[] {
  return isMerge(root)
    ? git(root, 'diff', '--name-only', '--no-renames', '-z', 'HEAD^1', 'HEAD')
        .split('\0')
        .filter((file) => file !== '')
    : [];
}

function packagesFor(file: string, rules: TestRules): readonly string[] | undefined {
  const [longest] = Object.keys(rules)
    .filter((start) => file.startsWith(start))
    .sort((left, right) => right.length - left.length);

  return longest === undefined ? undefined : rules[longest];
}

/** The packages whose tests have to run, or `undefined` for every test there is. */
export function packagesToTest(
  changed: readonly string[],
  rules: TestRules = TESTS_FOR,
): string[] | undefined {
  const packages = new Set<string>();

  for (const file of changed) {
    const affected = packagesFor(file, rules);

    if (affected === undefined) {
      return undefined;
    }

    affected.forEach((name) => packages.add(name));
  }

  return changed.length === 0
    ? undefined
    : [...packages].sort((left, right) => (left < right ? -1 : 1));
}

export function testFilesOf(packages: readonly string[] | undefined): string[] {
  return packages === undefined
    ? configDefaults.include
    : packages.flatMap((name) =>
        configDefaults.include.map((pattern) => `packages/${name}/${pattern}`),
      );
}

export interface TestSettings {
  include: string[];
  passWithNoTests: boolean;
}

/** Chooses tests only for a pull request into `main`: one into another branch can move to `main` without a new run. */
export function testSettings(root: string, env: NodeJS.ProcessEnv): TestSettings {
  if (env.ONLY_AFFECTED_TESTS !== 'true' || env.GITHUB_BASE_REF !== 'main') {
    return { include: testFilesOf(undefined), passWithNoTests: false };
  }

  const packages = packagesToTest(changedFiles(root));
  const chosen = packages === undefined ? 'every package' : packages.join(', ') || 'no package';

  process.stderr.write(`This pull request can affect the tests of ${chosen}.\n`);

  return { include: testFilesOf(packages), passWithNoTests: packages?.length === 0 };
}
