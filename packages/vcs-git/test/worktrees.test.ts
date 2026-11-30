import type * as Fs from 'node:fs';
import { existsSync, readdirSync } from 'node:fs';
import type * as FsPromises from 'node:fs/promises';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { GitError } from '../src/errors.js';
import { createCheckouts } from '../src/worktrees.js';
import {
  makeRepo,
  makeTempDir,
  restoreEnv,
  useGitConfig,
  type TestRepo,
} from './helpers/make-repo.js';

const faults = vi.hoisted(() => ({ rmRoot: 0, realpath: 0 }));

vi.mock('node:fs/promises', async (importOriginal) => {
  const actual = await importOriginal<typeof FsPromises>();

  return {
    ...actual,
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

  it('removes the temporary folder when resolving its real path fails', async () => {
    faults.realpath = 1;

    await expect(
      createCheckouts(repo.dir, { baseCommit: commit, headCommit: commit }),
    ).rejects.toThrow('injected realpath failure');
    expect(readdirSync(temp)).toEqual([]);
  });
});
