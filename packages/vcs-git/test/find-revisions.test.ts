import { realpathSync } from 'node:fs';
import { join } from 'node:path';
import { mkdir } from 'node:fs/promises';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { GitError } from '../src/errors.js';
import { findRevisions, type FindRevisionsOptions } from '../src/index.js';
import { makeRepo, useGitConfig, type TestRepo } from './helpers/make-repo.js';

interface Compared {
  baseRef: string;
  headRef: string;
  headCommit: string;
  changed: string[];
}

let restoreConfig: () => Promise<void>;

beforeAll(async () => {
  restoreConfig = await useGitConfig();
});

afterAll(async () => {
  await restoreConfig();
});

async function open(
  repo: TestRepo,
  options: Omit<FindRevisionsOptions, 'repoRoot'>,
): Promise<Compared> {
  const { baseRef, headRef, adapter } = await findRevisions({ repoRoot: repo.dir, ...options });
  const revisions = await adapter.resolveRevisions({});

  try {
    const diff = await adapter.getUnifiedDiff(revisions);
    const changed = [...diff.matchAll(/^diff --git a\/.* b\/(.*)$/gm)].map(
      (match) => match[1] ?? '',
    );

    expect(revisions.headRef).toBe(headRef);

    return { baseRef, headRef, headCommit: revisions.headCommit, changed };
  } finally {
    await revisions.cleanup();
  }
}

async function refusal(
  repo: TestRepo,
  options: Omit<FindRevisionsOptions, 'repoRoot'>,
): Promise<GitError> {
  const error: unknown = await findRevisions({ repoRoot: repo.dir, ...options }).catch(
    (thrown: unknown) => thrown,
  );

  expect(error).toBeInstanceOf(GitError);

  return error as GitError;
}

async function addFile(repo: TestRepo, path: string): Promise<string> {
  await repo.write(path, `export const file = '${path}';\n`);

  return repo.commit(`add ${path}`);
}

async function branchWith(repo: TestRepo, name: string, path: string): Promise<string> {
  await repo.git('checkout', '--quiet', '-b', name, 'main');
  const commit = await addFile(repo, path);

  await repo.git('checkout', '--quiet', 'main');

  return commit;
}

async function mergeInto(repo: TestRepo, target: string, name: string): Promise<void> {
  await repo.git('checkout', '--quiet', target);
  await repo.git('merge', '--no-ff', '--no-edit', '--quiet', name);
}

describe('findRevisions', { timeout: 120_000 }, () => {
  describe('in a repo with a remote', () => {
    let repo: TestRepo;
    const commits = { local: '', remoteOnly: '', localTwin: '', branchNotTag: '' };

    beforeAll(async () => {
      repo = await makeRepo();
      await addFile(repo, 'start.ts');
      commits.local = await branchWith(repo, 'feat/local', 'local.ts');
      commits.remoteOnly = await branchWith(repo, 'gone', 'remote-only.ts');
      await repo.git('update-ref', 'refs/remotes/origin/feat/remote', 'gone');
      await repo.git('branch', '-D', 'gone');
      commits.localTwin = await branchWith(repo, 'twin', 'local-twin.ts');
      await repo.git('update-ref', 'refs/remotes/origin/twin', commits.remoteOnly);
      commits.branchNotTag = await branchWith(repo, 'release', 'release-branch.ts');
      await repo.git('tag', 'release', commits.local);
      await repo.git('branch', 'just-started');
      await addFile(repo, 'newer-on-main.ts');
      await repo.git('remote', 'add', 'origin', 'https://github.com/acme/shop.git');
      await repo.git('update-ref', 'refs/remotes/origin/main', 'main');
      await repo.git('symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/main');
    }, 120_000);

    afterAll(async () => {
      await repo.cleanup();
    });

    it('compares a local branch with the main branch from where it left it', async () => {
      expect(await open(repo, { what: 'feat/local' })).toEqual({
        baseRef: 'origin/main',
        headRef: 'feat/local',
        headCommit: commits.local,
        changed: ['local.ts'],
      });
    });

    it('finds a branch that is only on the remote by its plain name', async () => {
      expect(await open(repo, { what: 'feat/remote' })).toEqual({
        baseRef: 'origin/main',
        headRef: 'origin/feat/remote',
        headCommit: commits.remoteOnly,
        changed: ['remote-only.ts'],
      });
    });

    it('takes the local one of a branch that is in both places', async () => {
      expect(await open(repo, { what: 'twin' })).toMatchObject({
        headRef: 'twin',
        headCommit: commits.localTwin,
      });
    });

    it('takes the branch and not the tag of the same name', async () => {
      expect(await open(repo, { what: 'release' })).toMatchObject({
        headRef: 'release',
        headCommit: commits.branchNotTag,
      });
    });

    it('reads what is no branch the way git does', async () => {
      expect(await open(repo, { what: commits.local })).toMatchObject({
        headRef: commits.local,
        headCommit: commits.local,
      });
      expect(await open(repo, { headRef: 'origin/feat/remote' })).toMatchObject({
        headRef: 'origin/feat/remote',
        headCommit: commits.remoteOnly,
      });
    });

    it('takes the checked-out branch without a word', async () => {
      await repo.git('checkout', '--quiet', 'feat/local');

      try {
        expect(await open(repo, {})).toMatchObject({
          baseRef: 'origin/main',
          headRef: 'feat/local',
          headCommit: commits.local,
        });
      } finally {
        await repo.git('checkout', '--quiet', 'main');
      }
    });

    it('takes the checked-out commit when no branch is checked out, also when it is named HEAD', async () => {
      await repo.git('checkout', '--quiet', '--detach', commits.local);

      try {
        const expected = { headRef: 'HEAD', headCommit: commits.local, changed: ['local.ts'] };

        expect(await open(repo, {})).toMatchObject(expected);
        expect(await open(repo, { what: 'HEAD' })).toMatchObject(expected);
      } finally {
        await repo.git('checkout', '--quiet', 'main');
      }
    });

    it('gives the top folder of the repo from a folder inside it', async () => {
      await mkdir(join(repo.dir, 'src'), { recursive: true });

      const found = await findRevisions({ repoRoot: join(repo.dir, 'src'), what: 'feat/local' });

      expect(found.repoRoot).toBe(realpathSync.native(repo.dir));
    });

    it('stops for a branch without changes of its own', async () => {
      expect(await refusal(repo, { what: 'just-started' })).toMatchObject({
        code: 'nothing-to-compare',
        message: expect.stringMatching(/'just-started' .*'origin\/main'/) as string,
      });
      expect((await refusal(repo, { what: 'main' })).code).toBe('nothing-to-compare');
      expect((await refusal(repo, {})).code).toBe('nothing-to-compare');
    });

    it('says that a branch it does not find may need a fetch', async () => {
      expect(await refusal(repo, { what: 'feat/nowhere' })).toMatchObject({
        code: 'unknown-ref',
        message: expect.stringMatching(/^Unknown ref 'feat\/nowhere'.*git fetch/) as string,
      });
    });

    it.each(['--upload-pack=x', 'main@{1}', ''])('refuses %j as a name', async (name) => {
      expect((await refusal(repo, { what: name })).message).toMatch(/not a valid ref|reflog/);
      expect((await refusal(repo, { headRef: name })).message).toMatch(/not a valid ref|reflog/);
      expect((await refusal(repo, { what: 'twin', baseRef: name })).message).toMatch(
        /not a valid ref|reflog/,
      );
    });
  });

  describe('for a branch that is merged already', () => {
    let repo: TestRepo;

    beforeAll(async () => {
      repo = await makeRepo();
      await addFile(repo, 'start.ts');
      await branchWith(repo, 'merged', 'merged.ts');
      await branchWith(repo, 'took-main-in', 'took-main-in.ts');
      await branchWith(repo, 'inner', 'inner.ts');
      await branchWith(repo, 'outer', 'outer.ts');
      await branchWith(repo, 'squashed', 'squashed.ts');
      await branchWith(repo, 'rebased', 'rebased.ts');
      await addFile(repo, 'main-1.ts');
      await mergeInto(repo, 'took-main-in', 'main');
      await mergeInto(repo, 'outer', 'inner');
      await mergeInto(repo, 'main', 'merged');
      await addFile(repo, 'main-2.ts');
      await mergeInto(repo, 'main', 'took-main-in');
      await mergeInto(repo, 'main', 'outer');
      await repo.git('merge', '--squash', '--quiet', 'squashed');
      await repo.commit('squashed');
      await repo.git('cherry-pick', 'rebased');
      await addFile(repo, 'main-3.ts');
      await repo.git('branch', 'fast-forward');
      await addFile(repo, 'main-4.ts');
    }, 120_000);

    afterAll(async () => {
      await repo.cleanup();
    });

    it.each([
      { how: 'with a merge commit', name: 'merged', changed: ['merged.ts'] },
      { how: 'after it took main in', name: 'took-main-in', changed: ['took-main-in.ts'] },
      { how: 'as part of another branch', name: 'inner', changed: ['inner.ts'] },
      { how: 'together with another branch', name: 'outer', changed: ['inner.ts', 'outer.ts'] },
      { how: 'squashed', name: 'squashed', changed: ['squashed.ts'] },
      { how: 'rebased', name: 'rebased', changed: ['rebased.ts'] },
    ])('shows what it changed when merged $how', async ({ name, changed }) => {
      expect(await open(repo, { what: name })).toMatchObject({ headRef: name, changed });
      expect(await open(repo, { what: name, baseRef: 'main' })).toMatchObject({ changed });
    });

    it('stops when it was only moved forward, and no merge is left to see', async () => {
      expect((await refusal(repo, { what: 'fast-forward' })).code).toBe('nothing-to-compare');
    });
  });

  describe('the main branch', () => {
    let repo: TestRepo;

    beforeAll(async () => {
      repo = await makeRepo();
      await addFile(repo, 'start.ts');
      await branchWith(repo, 'feature', 'feature.ts');
      await repo.git('branch', '-m', 'main', 'trunk');
    });

    afterAll(async () => {
      await repo.cleanup();
    });

    async function withRefs(refs: string[], use: () => Promise<void>): Promise<void> {
      for (const ref of refs) {
        await repo.git('update-ref', ref, 'trunk');
      }

      try {
        await use();
      } finally {
        for (const ref of refs) {
          await repo.git('update-ref', '-d', ref);
        }
      }
    }

    async function baseOf(options: { baseRef?: string } = {}): Promise<string> {
      return (await findRevisions({ repoRoot: repo.dir, what: 'feature', ...options })).baseRef;
    }

    it('is the only one of main and master in a repo without a remote', async () => {
      await withRefs(['refs/heads/master'], async () => {
        expect(await baseOf()).toBe('master');
      });
      await withRefs(['refs/heads/main'], async () => {
        expect(await baseOf()).toBe('main');
      });
    });

    it('stops when there is none, or two, and names --base', async () => {
      const stopped = {
        code: 'no-main-branch',
        message: expect.stringContaining('--base <ref>') as string,
      };

      expect(await refusal(repo, { what: 'feature' })).toMatchObject(stopped);
      await withRefs(['refs/heads/main', 'refs/heads/master'], async () => {
        expect(await refusal(repo, { what: 'feature' })).toMatchObject(stopped);
      });
      expect(await baseOf({ baseRef: 'trunk' })).toBe('trunk');
    });

    describe('with a remote', () => {
      beforeAll(async () => {
        await repo.git('remote', 'add', 'origin', 'https://github.com/acme/shop.git');
      });

      it('is what origin/HEAD points to, whatever its name', async () => {
        await withRefs(['refs/remotes/origin/develop', 'refs/remotes/origin/main'], async () => {
          await repo.git('symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/develop');

          try {
            expect(await baseOf()).toBe('origin/develop');
          } finally {
            await repo.git('symbolic-ref', '--delete', 'refs/remotes/origin/HEAD');
          }
        });
      });

      it('does not follow origin/HEAD to a branch that is gone', async () => {
        await withRefs(['refs/remotes/origin/main', 'refs/heads/master'], async () => {
          await repo.git('symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/gone');

          try {
            expect(await baseOf()).toBe('origin/main');
          } finally {
            await repo.git('symbolic-ref', '--delete', 'refs/remotes/origin/HEAD');
          }
        });
      });

      it('stops when the remote has both main and master, and works with --base', async () => {
        const both = ['refs/remotes/origin/main', 'refs/remotes/origin/master'];

        await withRefs([...both, 'refs/heads/main'], async () => {
          const { code, message } = await refusal(repo, { what: 'feature' });

          expect(code).toBe('no-main-branch');
          expect(message).toContain('--base <ref>');
          expect(message).toContain('git remote set-head origin --auto');
          expect(await baseOf({ baseRef: 'master' })).toBe('origin/master');
        });
      });

      it('is a local one when the remote has none', async () => {
        await withRefs(['refs/heads/main'], async () => {
          expect(await baseOf()).toBe('main');
        });
      });
    });
  });
});
