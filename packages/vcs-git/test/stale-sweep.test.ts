import { spawn } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  isProcessAlive,
  isStale,
  parseWorktreeList,
  sweepStaleFolders,
  sweepStaleWorktrees,
} from '../src/stale-sweep.js';
import { lockReason } from '../src/worktrees.js';
import { makeRepo, useGitConfig, type TestRepo } from './helpers/make-repo.js';

function deadPid(): Promise<number> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['-e', '']);

    child.once('error', reject);
    child.once('exit', () => {
      if (child.pid === undefined) {
        reject(new Error('no pid'));
      } else {
        resolve(child.pid);
      }
    });
  });
}

describe('parseWorktreeList', () => {
  it('reads paths and lock reasons', () => {
    const porcelain = [
      'worktree /repo',
      'HEAD abc',
      'branch refs/heads/main',
      '',
      'worktree /tmp/diffthread-x/base',
      'HEAD def',
      'detached',
      'locked diffthread pid=42',
      '',
      'worktree /tmp/other',
      'HEAD 123',
      'detached',
      'locked',
      '',
    ].join('\n');

    expect(parseWorktreeList(porcelain)).toEqual([
      { path: '/repo', lockReason: undefined },
      { path: '/tmp/diffthread-x/base', lockReason: 'diffthread pid=42' },
      { path: '/tmp/other', lockReason: '' },
    ]);
  });
});

describe('isStale', () => {
  it('needs our prefix, our lock reason and a dead owner', async () => {
    const dead = await deadPid();

    expect(isStale({ path: '/t/diffthread-a/base', lockReason: lockReason('a', dead) })).toBe(true);
    expect(isStale({ path: '/t/diffthread-a/base', lockReason: lockReason('a') })).toBe(false);
    expect(isStale({ path: '/t/other-a/base', lockReason: lockReason('a', dead) })).toBe(false);
    expect(isStale({ path: '/t/diffthread-a/base', lockReason: undefined })).toBe(false);
    expect(isStale({ path: '/t/diffthread-a/base', lockReason: 'someone else' })).toBe(false);
    expect(isStale({ path: 'diffthread-a/base', lockReason: lockReason('a', dead) })).toBe(false);
    expect(
      isStale({ path: '/t/diffthread-a/base', lockReason: lockReason('a', dead, 'other-host') }),
    ).toBe(false);
    expect(
      isStale({ path: '/t/diffthread-a/base', lockReason: `diffthread pid=${String(dead)}` }),
    ).toBe(false);
    expect(isProcessAlive(process.pid)).toBe(true);
  });
});

describe('sweepStaleWorktrees', { timeout: 60_000 }, () => {
  let repo: TestRepo;
  let restoreConfig: () => Promise<void>;

  beforeAll(async () => {
    restoreConfig = await useGitConfig();
    repo = await makeRepo();
    await repo.write('a.ts', 'export const a = 1;\n');
    await repo.commit('init');
  });

  afterAll(async () => {
    await repo.cleanup();
    await restoreConfig();
  });

  async function lockedWorktree(pid: number): Promise<string> {
    const root = await mkdtemp(join(tmpdir(), 'diffthread-'));
    const path = join(root, 'base');

    await repo.git(
      'worktree',
      'add',
      '--detach',
      '--lock',
      '--reason',
      lockReason('a', pid),
      path,
      'HEAD',
    );

    return path;
  }

  it("removes a dead run's worktree and keeps a live run's", async () => {
    const stale = await lockedWorktree(await deadPid());
    const live = await lockedWorktree(process.pid);

    await sweepStaleWorktrees(repo.dir);

    const listing = await repo.git('worktree', 'list', '--porcelain');

    expect(existsSync(stale)).toBe(false);
    expect(existsSync(join(stale, '..'))).toBe(false);
    expect(existsSync(live)).toBe(true);
    expect(listing).toContain(lockReason('a'));
    expect(listing.split('\n').filter((l) => l.startsWith('worktree '))).toHaveLength(2);

    await repo.git('worktree', 'remove', '--force', '--force', live);
    await rm(join(live, '..'), { recursive: true, force: true });
  });

  it("removes a dead run's entry whose folder is gone, and leaves the user's own worktrees", async () => {
    const stale = await lockedWorktree(await deadPid());
    const userRoot = await mkdtemp(join(tmpdir(), 'dt-user-worktree-'));
    const userWorktree = join(userRoot, 'offline-drive');

    await repo.git('worktree', 'add', '--detach', userWorktree, 'HEAD');
    await rm(join(stale, '..'), { recursive: true, force: true });
    await rm(userRoot, { recursive: true, force: true });

    try {
      await sweepStaleWorktrees(repo.dir);

      const listing = await repo.git('worktree', 'list', '--porcelain');

      expect(listing).not.toContain('diffthread pid=');
      expect(listing).toContain('offline-drive');
      expect(readdirSync(join(repo.dir, '.git', 'worktrees'))).toEqual(['offline-drive']);
    } finally {
      await repo.git('worktree', 'prune');
    }
  });

  it('treats a failure to list worktrees as nothing to sweep', async () => {
    const notARepo = await mkdtemp(join(tmpdir(), 'dt-not-a-repo-'));

    try {
      await expect(sweepStaleWorktrees(notARepo)).resolves.toBeUndefined();
    } finally {
      await rm(notARepo, { recursive: true, force: true });
    }
  });

  it('stops when aborted', async () => {
    const stale = await lockedWorktree(await deadPid());
    const controller = new AbortController();

    controller.abort();

    try {
      await expect(sweepStaleWorktrees(repo.dir, controller.signal)).rejects.toMatchObject({
        name: 'AbortError',
      });
      expect(existsSync(stale)).toBe(true);
    } finally {
      await sweepStaleWorktrees(repo.dir);
    }
  });
});

describe('sweepStaleFolders', () => {
  it('removes only a folder that names this computer and a process that is gone', async () => {
    const dead = await deadPid();
    const elsewhere = await mkdtemp(join(tmpdir(), 'dt-elsewhere-'));

    const folder = async (owner?: string, prefix = 'diffthread-'): Promise<string> => {
      const path = await mkdtemp(join(tmpdir(), prefix));

      if (owner !== undefined) {
        await writeFile(join(path, 'owner'), owner);
      }

      return path;
    };

    const stale = await folder(lockReason('a', dead));

    await mkdir(join(stale, 'base'));

    const link = `${stale}-link`;
    const kept = [
      await folder(lockReason('a')),
      await folder(lockReason('a', dead, 'other-host')),
      await folder(),
      await folder(lockReason('a', dead), 'dt-other-'),
    ];

    await writeFile(join(elsewhere, 'owner'), lockReason('a', dead));
    await symlink(elsewhere, link, 'junction');

    try {
      await sweepStaleFolders();

      expect(existsSync(stale)).toBe(false);
      expect(kept.map((path) => existsSync(path))).toEqual(kept.map(() => true));
      expect(existsSync(link)).toBe(true);
      expect(existsSync(join(elsewhere, 'owner'))).toBe(true);
    } finally {
      for (const path of [stale, link, elsewhere, ...kept]) {
        await rm(path, { recursive: true, force: true });
      }
    }
  });
});
