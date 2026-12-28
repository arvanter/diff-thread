import { execFile } from 'node:child_process';
import { chmodSync, existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { mkdir, rm } from 'node:fs/promises';
import { hostname, tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { promisify } from 'node:util';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { GitError } from '../src/errors.js';
import { getUnifiedDiff, resolveRevisions, type ResolvedRevisions } from '../src/index.js';
import {
  makeRepo,
  makeTempDir,
  restoreEnv,
  useGitConfig,
  type TestRepo,
} from './helpers/make-repo.js';

const exec = promisify(execFile);

async function worktreeCount(repo: TestRepo): Promise<number> {
  const listing = await repo.git('worktree', 'list', '--porcelain');

  return listing.split('\n').filter((line) => line.startsWith('worktree ')).length;
}

async function rejection(promise: Promise<unknown>): Promise<GitError> {
  const error: unknown = await promise.then(
    () => new Error('expected a rejection'),
    (e: unknown) => e,
  );

  expect(error).toBeInstanceOf(GitError);

  return error as GitError;
}

describe('resolveRevisions', { timeout: 120_000 }, () => {
  let repo: TestRepo;
  let restoreConfig: () => Promise<void>;
  const commits = { forkPoint: '', feature: '', mainAhead: '' };

  beforeAll(async () => {
    restoreConfig = await useGitConfig();
    repo = await makeRepo();
    await repo.write('src/a.ts', 'export const a = 1;\n');
    await repo.write('src/deep/b.ts', 'export const b = 2;\n');
    commits.forkPoint = await repo.commit('fork point');
    await repo.git('checkout', '-b', 'feature');
    await repo.write('src/a.ts', 'export const a = 10;\n');
    commits.feature = await repo.commit('feature change');
    await repo.git('checkout', 'main');
    await repo.write('src/newer-on-main.ts', 'export const newer = true;\n');
    commits.mainAhead = await repo.commit('main moves on');
    await repo.git('checkout', 'feature');
  });

  afterAll(async () => {
    await repo.cleanup();
    await restoreConfig();
  });

  async function withRevisions(
    options: Partial<Parameters<typeof resolveRevisions>[0]>,
    use: (revisions: ResolvedRevisions) => Promise<void>,
  ): Promise<void> {
    const revisions = await resolveRevisions({ repoRoot: repo.dir, baseRef: 'main', ...options });

    try {
      await use(revisions);
    } finally {
      await revisions.cleanup();
    }
  }

  it('compares the merge-base with head, so newer base commits stay out', async () => {
    await withRevisions({}, async (revisions) => {
      expect(revisions.headRef).toBe('HEAD');
      expect(revisions.baseCommit).toBe(commits.forkPoint);
      expect(revisions.headCommit).toBe(commits.feature);
      expect(revisions.repoRoot).toBe(realpathSync.native(repo.dir));

      const diff = await getUnifiedDiff(revisions);

      expect(diff).toContain('diff --git a/src/a.ts b/src/a.ts');
      expect(diff).not.toContain('newer-on-main');
    });
  });

  it('reports the head ref it was given', async () => {
    await withRevisions({ headRef: 'feature' }, async (revisions) => {
      expect(revisions.headRef).toBe('feature');
      expect(revisions.headCommit).toBe(commits.feature);
    });
  });

  it('checks out a head ref other than the current branch', async () => {
    await withRevisions({ baseRef: 'feature', headRef: 'main' }, async (revisions) => {
      expect(revisions.baseCommit).toBe(commits.forkPoint);
      expect(revisions.headCommit).toBe(commits.mainAhead);
      expect(readFileSync(join(revisions.headPath, 'src/a.ts'), 'utf8')).toBe(
        'export const a = 1;\n',
      );
      expect(existsSync(join(revisions.headPath, 'src/newer-on-main.ts'))).toBe(true);
      expect(await repo.git('rev-parse', 'HEAD')).toBe(commits.feature);
    });
  });

  it('locks its worktrees with this process, run and host', async () => {
    await withRevisions({}, async (revisions) => {
      const listing = await repo.git('worktree', 'list', '--porcelain');
      const run = basename(dirname(revisions.basePath));
      const reason = `locked diffthread pid=${String(process.pid)} run=${run} host=${hostname()}`;

      expect(listing.split('\n').filter((line) => line === reason)).toHaveLength(2);
    });
  });

  it('picks the lowest of several merge-bases', async () => {
    await repo.git('checkout', '-b', 'cross-a', commits.forkPoint);
    await repo.write('cross-a.ts', 'export {};\n');

    const a = await repo.commit('cross a');

    await repo.git('checkout', '-b', 'cross-b', commits.forkPoint);
    await repo.write('cross-b.ts', 'export {};\n');

    const b = await repo.commit('cross b');

    await repo.git('merge', '--no-edit', '--quiet', 'cross-a');
    await repo.git('checkout', 'cross-a');
    await repo.git('merge', '--no-edit', '--quiet', b);
    await repo.git('checkout', 'feature');

    try {
      await withRevisions({ baseRef: 'cross-a', headRef: 'cross-b' }, async (revisions) => {
        expect(revisions.baseCommit).toBe([a, b].sort()[0]);
      });
    } finally {
      await repo.git('branch', '-D', 'cross-a', 'cross-b');
    }
  });

  it('checks out committed content only and flags edits to tracked files', async () => {
    await repo.write('untracked.ts', 'export const u = 1;\n');

    try {
      await withRevisions({}, async (revisions) => {
        expect(revisions.hasUncommittedChanges).toBe(false);
      });

      await repo.write('src/a.ts', 'export const a = "uncommitted";\n');
      await withRevisions({}, async (revisions) => {
        expect(revisions.hasUncommittedChanges).toBe(true);
        expect(readFileSync(join(revisions.basePath, 'src/a.ts'), 'utf8')).toBe(
          'export const a = 1;\n',
        );
        expect(readFileSync(join(revisions.headPath, 'src/a.ts'), 'utf8')).toBe(
          'export const a = 10;\n',
        );
        expect(existsSync(join(revisions.headPath, 'src/newer-on-main.ts'))).toBe(false);
        expect(existsSync(join(revisions.headPath, 'untracked.ts'))).toBe(false);
        expect(existsSync(join(revisions.basePath, 'untracked.ts'))).toBe(false);
      });
    } finally {
      await repo.git('checkout', '--', 'src/a.ts');
      await repo.remove('untracked.ts');
    }
  });

  it('resolves from a subdirectory to the top level', async () => {
    await withRevisions({ repoRoot: join(repo.dir, 'src', 'deep') }, async (revisions) => {
      expect(revisions.repoRoot).toBe(realpathSync.native(repo.dir));
    });
  });

  it.runIf(process.platform === 'win32')(
    'returns the on-disk case when the cwd is typed in another case',
    async () => {
      const typed = repo.dir.toUpperCase();

      await withRevisions({ repoRoot: typed }, async (revisions) => {
        expect(basename(revisions.repoRoot)).toBe(basename(realpathSync.native(repo.dir)));
      });
    },
  );

  it('removes every worktree on cleanup, and cleanup is idempotent and concurrent-safe', async () => {
    const revisions = await resolveRevisions({ repoRoot: repo.dir, baseRef: 'main' });

    expect(await worktreeCount(repo)).toBe(3);
    await Promise.all([revisions.cleanup(), revisions.cleanup()]);
    await revisions.cleanup();

    expect(await worktreeCount(repo)).toBe(1);
    expect(existsSync(dirname(revisions.basePath))).toBe(false);
  });

  it('cleans up when the caller throws', async () => {
    let created: ResolvedRevisions | undefined;

    const failing = async (): Promise<void> => {
      const revisions = await resolveRevisions({ repoRoot: repo.dir, baseRef: 'main' });

      created = revisions;

      try {
        throw new Error('analysis failed');
      } finally {
        await revisions.cleanup();
      }
    };

    await expect(failing()).rejects.toThrow('analysis failed');
    expect(created).toBeDefined();
    expect(await worktreeCount(repo)).toBe(1);
  });

  it('does not run the user hooks', async () => {
    const markerDir = await makeTempDir('hooks');
    const marker = join(markerDir, 'post-checkout-ran').replace(/\\/g, '/');
    const hooks = join(repo.dir, '.git', 'hooks');
    const hook = join(hooks, 'post-checkout');
    const control = join(markerDir, 'control');

    await mkdir(hooks, { recursive: true });
    await repo.write('.git/hooks/post-checkout', `#!/bin/sh\necho ran > "${marker}"\n`);
    chmodSync(hook, 0o755);

    await exec('git', ['-c', `core.hooksPath=${hooks}`, 'worktree', 'add', '--detach', control], {
      cwd: repo.dir,
    });
    expect(existsSync(marker)).toBe(true);
    await repo.git('worktree', 'remove', '--force', control);
    await rm(marker);
    await repo.git('config', 'core.hooksPath', hooks);

    try {
      await withRevisions({}, () => Promise.resolve());
      expect(existsSync(marker)).toBe(false);
    } finally {
      await repo.git('config', '--unset', 'core.hooksPath');
      await repo.remove('.git/hooks/post-checkout');
      await rm(markerDir, { recursive: true, force: true });
    }
  });

  it('does not run hooks defined in config', async () => {
    const markerDir = await makeTempDir('config-hooks');
    const marker = (event: string): string => join(markerDir, event).replace(/\\/g, '/');
    const events = ['post-checkout', 'reference-transaction'];
    const hookConfig = events.flatMap((event) => [
      `[hook "${event}-marker"]`,
      `\tevent = ${event}`,
      `\tcommand = touch \\"${marker(event)}\\"`,
    ]);
    const control = join(markerDir, 'control');
    const restoreHooks = await useGitConfig(hookConfig);

    try {
      await exec('git', ['worktree', 'add', '--detach', control], { cwd: repo.dir });
      expect(events.map((event) => existsSync(marker(event)))).toEqual([true, true]);
      await repo.git('worktree', 'remove', '--force', control);
      await Promise.all(events.map((event) => rm(marker(event))));

      await withRevisions({}, () => Promise.resolve());
      expect(events.map((event) => existsSync(marker(event)))).toEqual([false, false]);
    } finally {
      await restoreHooks();
      await rm(markerDir, { recursive: true, force: true });
    }
  });

  it.each([
    {
      label: 'an unknown base ref',
      refs: { baseRef: 'no-such-branch' },
      message: /Unknown ref 'no-such-branch'/,
    },
    { label: 'an unknown head ref', refs: { headRef: 'nope' }, message: /Unknown ref 'nope'/ },
    {
      label: 'a ref that looks like an option',
      refs: { baseRef: '--output=pwned' },
      message: /start with '-'/,
    },
    { label: 'an empty ref', refs: { headRef: '' }, message: /cannot be empty/ },
    { label: 'a reflog ref', refs: { headRef: 'HEAD@{1}' }, message: /reflog or the clock/ },
    { label: 'a dated ref', refs: { baseRef: 'main@{yesterday}' }, message: /reflog/ },
    { label: 'a previous-branch ref', refs: { baseRef: '@{-1}' }, message: /reflog/ },
  ])('rejects $label', async ({ refs, message }) => {
    const error = await rejection(
      resolveRevisions({ repoRoot: repo.dir, baseRef: 'main', ...refs }),
    );

    expect(error.code).toBe('unknown-ref');
    expect(error.message).toMatch(message);
    expect(existsSync(join(repo.dir, 'pwned'))).toBe(false);
    expect(await worktreeCount(repo)).toBe(1);
  });

  it('rejects unrelated histories', async () => {
    await repo.git('checkout', '--orphan', 'unrelated');
    await repo.git('rm', '-rf', '--quiet', '.');
    await repo.write('other.ts', 'export {};\n');
    await repo.commit('unrelated root');
    await repo.git('checkout', 'feature');

    const error = await rejection(
      resolveRevisions({ repoRoot: repo.dir, baseRef: 'main', headRef: 'unrelated' }),
    );

    expect(error.code).toBe('no-merge-base');
    expect(error.message).toMatch(/unrelated histories/);
    expect(await worktreeCount(repo)).toBe(1);
  });

  it('rejects a directory outside any repository, a missing one, and a bare repository', async () => {
    const plain = await makeTempDir('plain');
    const bare = await makeTempDir('bare');

    await exec('git', ['init', '--bare'], { cwd: bare });

    const outside = await rejection(resolveRevisions({ repoRoot: plain, baseRef: 'main' }));
    const missing = await rejection(
      resolveRevisions({ repoRoot: join(plain, 'missing'), baseRef: 'main' }),
    );
    const bareError = await rejection(resolveRevisions({ repoRoot: bare, baseRef: 'main' }));

    expect(outside.code).toBe('not-a-repo');
    expect(outside.message).toMatch(/not inside a git working tree/);
    expect(missing.code).toBe('not-a-repo');
    expect(missing.message).toMatch(/not a directory/);
    expect(bareError.code).toBe('not-a-repo');
    expect(bareError.message).toMatch(/bare repository/);

    await rm(plain, { recursive: true, force: true });
    await rm(bare, { recursive: true, force: true });
  });

  it('includes the remote when there is one', async () => {
    await withRevisions({}, async (revisions) => {
      expect(revisions).not.toHaveProperty('remote');
    });
    await repo.git('remote', 'add', 'origin', 'https://token@github.com/o/r.git');

    try {
      await withRevisions({}, async (revisions) => {
        expect(revisions.remote).toEqual({
          url: 'https://github.com/o/r.git',
          id: 'github.com/o/r',
        });
      });
    } finally {
      await repo.git('remote', 'remove', 'origin');
    }
  });

  it('rejects an already-aborted call without creating anything', async () => {
    const error: unknown = await resolveRevisions({
      repoRoot: repo.dir,
      baseRef: 'main',
      signal: AbortSignal.abort(),
    }).catch((e: unknown) => e);

    expect((error as Error).name).toBe('AbortError');
    expect(await worktreeCount(repo)).toBe(1);
  });
});

describe('resolveRevisions abort', { timeout: 120_000 }, () => {
  let manyFiles: TestRepo;
  let commit: string;
  let restoreConfig: () => Promise<void>;

  beforeAll(async () => {
    restoreConfig = await useGitConfig();
    manyFiles = await makeRepo();

    for (let i = 0; i < 3000; i += 1) {
      await manyFiles.write(
        `files/f${String(i)}.ts`,
        `export const v${String(i)} = ${String(i)};\n`,
      );
    }

    commit = await manyFiles.commit('many files');
  }, 120_000);

  afterAll(async () => {
    await manyFiles.cleanup();
    await restoreConfig();
  }, 120_000);

  async function repoWithManyFiles(): Promise<TestRepo> {
    const repo = await makeRepo();
    const objects = join(manyFiles.dir, '.git', 'objects').replaceAll('\\', '/');

    await repo.write('.git/objects/info/alternates', `${objects}\n`);
    await repo.git('update-ref', 'HEAD', commit);

    return repo;
  }

  const TEMP_VARIABLES = ['TMPDIR', 'TMP', 'TEMP'] as const;

  async function withPrivateTemp(use: (dir: string) => Promise<void>): Promise<void> {
    const dir = await makeTempDir('private-tmp');
    const previous = TEMP_VARIABLES.map((name) => process.env[name]);

    for (const name of TEMP_VARIABLES) {
      process.env[name] = dir;
    }

    try {
      expect(tmpdir()).toBe(dir);
      await use(dir);
    } finally {
      TEMP_VARIABLES.forEach((name, i) => {
        restoreEnv(name, previous[i]);
      });
      await rm(dir, { recursive: true, force: true });
    }
  }

  it.each([
    { phase: 'worktree registration', trigger: 'locked' },
    { phase: 'checkout', trigger: 'index.lock' },
  ])('leaves nothing behind when aborted during $phase', async ({ trigger }) => {
    const repo = await repoWithManyFiles();

    try {
      const admin = join(repo.dir, '.git', 'worktrees');
      const lock = join(admin, 'base', 'locked');

      await withPrivateTemp(async (temp) => {
        const controller = new AbortController();
        const poll = setInterval(() => {
          const locked = (statSync(lock, { throwIfNoEntry: false })?.size ?? 0) > 0;

          if (locked && existsSync(join(admin, 'base', trigger))) {
            controller.abort();
          }
        }, 1);

        try {
          const error: unknown = await resolveRevisions({
            repoRoot: repo.dir,
            baseRef: 'HEAD',
            signal: controller.signal,
          }).catch((e: unknown) => e);

          expect(controller.signal.aborted).toBe(true);
          expect((error as Error).name).toBe('AbortError');
        } finally {
          clearInterval(poll);
        }

        expect(readdirSync(temp)).toEqual([]);
      });

      expect(await worktreeCount(repo)).toBe(1);
      expect(existsSync(admin) ? readdirSync(admin) : []).toEqual([]);
    } finally {
      await repo.cleanup();
    }
  });
});
