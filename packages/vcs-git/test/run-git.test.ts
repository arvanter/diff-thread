import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { GitError } from '../src/errors.js';
import { isSupportedGitVersion } from '../src/git-version.js';
import { gitEnvironment, runGit, runGitRaw } from '../src/run-git.js';
import { makeRepo, useGitConfig, type TestRepo } from './helpers/make-repo.js';

describe('runGit', { timeout: 60_000 }, () => {
  let repo: TestRepo;
  let restoreConfig: () => Promise<void>;
  const savedEnv = { ...process.env };

  beforeAll(async () => {
    restoreConfig = await useGitConfig();
    repo = await makeRepo();
    await repo.write('big.txt', `${'x'.repeat(99)}\n`.repeat(40_000));
    await repo.write('ünïcode.txt', 'naïve ☃ 😀\n');
    await repo.commit('init');
  });

  afterAll(async () => {
    await repo.cleanup();
    await restoreConfig();
  });

  afterEach(() => {
    for (const name of Object.keys(process.env)) {
      if (!(name in savedEnv)) {
        // eslint-disable-next-line @typescript-eslint/no-dynamic-delete -- restoring the environment needs a computed key
        delete process.env[name];
      }
    }

    Object.assign(process.env, savedEnv);
  });

  it('maps a missing git executable to git-not-found', async () => {
    process.env.PATH = '';

    const error: unknown = await runGit(['version'], { cwd: repo.dir }).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(GitError);
    expect((error as GitError).code).toBe('git-not-found');
    expect((error as GitError).message).toMatch(/git was not found on PATH/);
  });

  it('reports a missing working folder as git-failed, not as missing git', async () => {
    const missing = `${repo.dir}-missing`;
    const error: unknown = await runGit(['status'], { cwd: missing }).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(GitError);
    expect((error as GitError).code).toBe('git-failed');
    expect((error as GitError).message).toContain('does not exist');
  });

  it('turns a non-zero exit into git-failed, keeping stderr only as the detail', async () => {
    const error: unknown = await runGit(['-c', 'a.b=c', 'cat-file', '-p', 'nope'], {
      cwd: repo.dir,
    }).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(GitError);
    expect((error as GitError).code).toBe('git-failed');
    expect((error as GitError).message).toBe('git cat-file failed with exit code 128.');
    expect((error as GitError).detail).toMatch(/nope/);
  });

  it('collects output beyond 1 MB without splitting multibyte characters', async () => {
    const big = await runGit(['show', 'HEAD:big.txt'], { cwd: repo.dir });
    const unicode = await runGit(['show', 'HEAD:ünïcode.txt'], { cwd: repo.dir });

    expect(big.length).toBe(4_000_000);
    expect(unicode).toBe('naïve ☃ 😀\n');
  });

  it('ignores repository and config variables leaked from a hook environment', async () => {
    process.env.GIT_DIR = '/nonexistent';
    process.env.GIT_WORK_TREE = '/nonexistent';
    process.env.GIT_CONFIG_COUNT = '1';
    process.env.GIT_CONFIG_KEY_0 = 'core.quotePath';
    process.env.GIT_CONFIG_VALUE_0 = 'true';

    const result = await runGitRaw(['config', 'core.quotePath'], { cwd: repo.dir });

    expect(result.stdout.trim()).toBe('');
    expect(await runGit(['rev-parse', '--is-inside-work-tree'], { cwd: repo.dir })).toBe('true\n');
  });

  it('sets a fixed locale and disables prompts', () => {
    const env = gitEnvironment({ EXTRA: '1' });

    expect(env.LC_ALL).toBe('C');
    expect(env.GIT_TERMINAL_PROMPT).toBe('0');
    expect(env.EXTRA).toBe('1');
  });

  it('rejects with an AbortError when the signal is already aborted', async () => {
    const error: unknown = await runGit(['version'], {
      cwd: repo.dir,
      signal: AbortSignal.abort(),
    }).catch((e: unknown) => e);

    expect((error as Error).name).toBe('AbortError');
  });
});

describe('isSupportedGitVersion', () => {
  it.each([
    ['git version 2.33.0', true],
    ['git version 2.56.1.windows.1', true],
    ['git version 3.0.0', true],
    ['git version 2.32.9', false],
    ['git version 1.99.0', false],
    ['garbage', false],
  ])('%s → %s', (output, expected) => {
    expect(isSupportedGitVersion(output)).toBe(expected);
  });
});
