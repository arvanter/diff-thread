import type * as Fs from 'node:fs';
import { existsSync, readdirSync } from 'node:fs';
import type * as FsPromises from 'node:fs/promises';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { GitError } from '../src/errors.js';
import { createCheckouts, lockReason } from '../src/worktrees.js';
import {
  makeRepo,
  makeTempDir,
  restoreEnv,
  useGitConfig,
  type TestRepo,
} from './helpers/make-repo.js';

const RUN = 'diffthread-known';
const faults = vi.hoisted(() => ({ rmRoot: 0, realpath: 0, knownRun: false }));

vi.mock('node:fs/promises', async (importOriginal) => {
  const actual = await importOriginal<typeof FsPromises>();

  return {
    ...actual,
    mkdtemp: async (prefix: string): Promise<string> => {
      if (!faults.knownRun) {
        return actual.mkdtemp(prefix);
      }

      const folder = `${prefix}known`;

      await actual.mkdir(folder);

      return folder;
    },
    rm: async (...args: Parameters<typeof actual.rm>): Promise<void> => {
      const [path] = args;

      if (
        faults.rmRoot > 0 &&
        typeof path === 'string' &&
        basename(path).startsWith('diffthread-')
      ) {
        faults.rmRoot -= 1;

        throw new Error('injected rm failure');
      }

      await actual.rm(...args);
    },
  };
});

vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof Fs>();
  const original = actual.realpathSync;

  const native = (path: string): string => {
    if (faults.realpath > 0) {
      faults.realpath -= 1;

      throw new Error('injected realpath failure');
    }

    return original.native(path);
  };

  const realpathSync = Object.assign((path: string): string => original(path), { native });

  return { ...actual, realpathSync };
});

const TEMP_VARIABLES = ['TMPDIR', 'TMP', 'TEMP'] as const;

describe('createCheckouts', { timeout: 60_000 }, () => {
  let repo: TestRepo;
  let restoreConfig: () => Promise<void>;
  let commit: string;
  let temp: string;
  const previousTemp = TEMP_VARIABLES.map((name) => process.env[name]);

  beforeAll(async () => {
    restoreConfig = await useGitConfig();
    repo = await makeRepo();
    commit = await repo.commit('only');
    temp = await makeTempDir('private-tmp');

    for (const name of TEMP_VARIABLES) {
      process.env[name] = temp;
    }
  });

  afterEach(async () => {
    faults.rmRoot = 0;
    faults.realpath = 0;
    faults.knownRun = false;
    await repo.git('worktree', 'prune');
    await Promise.all(
      readdirSync(temp).map((name) => rm(`${temp}/${name}`, { recursive: true, force: true })),
    );
  });

  afterAll(async () => {
    TEMP_VARIABLES.forEach((name, i) => {
      restoreEnv(name, previousTemp[i]);
    });
    await rm(temp, { recursive: true, force: true });
    await repo.cleanup();
    await restoreConfig();
  });

  it('lets a failed cleanup be retried', async () => {
    expect(tmpdir()).toBe(temp);

    const checkouts = await createCheckouts(repo.dir, { baseCommit: commit, headCommit: commit });
    const root = dirname(checkouts.basePath);

    faults.rmRoot = 1;
    await expect(checkouts.cleanup()).rejects.toBeInstanceOf(AggregateError);
    expect(existsSync(root)).toBe(true);

    await checkouts.cleanup();
    expect(existsSync(root)).toBe(false);
  });

  it('reports a cleanup failure after a failed setup, keeping the setup error as cause', async () => {
    faults.rmRoot = 1;

    const failure: unknown = await createCheckouts(repo.dir, {
      baseCommit: commit,
      headCommit: 'f'.repeat(40),
    }).catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(AggregateError);
    expect((failure as AggregateError).cause).toBeInstanceOf(GitError);
  });

  async function lockedEntry(id: string, reason: string): Promise<string> {
    const entry = join(repo.dir, '.git', 'worktrees', id);

    await mkdir(entry, { recursive: true });
    await writeFile(join(entry, 'locked'), `${reason}\n`);

    return entry;
  }

  const failingSetup = async (): Promise<unknown> =>
    createCheckouts(repo.dir, { baseCommit: commit, headCommit: 'f'.repeat(40) }).catch(
      (error: unknown) => error,
    );

  it('removes an entry of its own that git had only locked, when the setup fails', async () => {
    const bare = await lockedEntry('base', lockReason(RUN));
    const cutOff = await lockedEntry('head', lockReason(RUN));

    faults.knownRun = true;

    await writeFile(join(cutOff, 'gitdir'), '');

    expect(await failingSetup()).toBeInstanceOf(GitError);
    expect([bare, cutOff].filter((entry) => existsSync(entry))).toEqual([]);
  });

  it('leaves entries of others and of other runs alone, when the setup fails', async () => {
    const finished = await createCheckouts(repo.dir, { baseCommit: commit, headCommit: commit });
    const others = [
      await lockedEntry('other-run', lockReason('diffthread-other')),
      await lockedEntry('other-process', lockReason(RUN, process.pid + 1)),
      await lockedEntry('other-host', lockReason(RUN, process.pid, 'another-host')),
      await lockedEntry('other-tool', 'initializing'),
    ];

    faults.knownRun = true;

    try {
      expect(await failingSetup()).toBeInstanceOf(GitError);
      expect(others.filter((entry) => !existsSync(entry))).toEqual([]);

      const listing = await repo.git('worktree', 'list', '--porcelain');
      const reason = `locked ${lockReason(basename(dirname(finished.basePath)))}`;

      expect(listing.split('\n').filter((line) => line === reason)).toHaveLength(2);
    } finally {
      await finished.cleanup();
      await Promise.all(others.map(async (entry) => rm(entry, { recursive: true, force: true })));
    }
  });

  it('removes the temporary folder when resolving its real path fails', async () => {
    faults.realpath = 1;

    await expect(
      createCheckouts(repo.dir, { baseCommit: commit, headCommit: commit }),
    ).rejects.toThrow('injected realpath failure');
    expect(readdirSync(temp)).toEqual([]);
  });
});
