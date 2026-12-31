import type * as ChildProcess from 'node:child_process';
import type * as FsPromises from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync } from 'node:fs';
import { mkdir, readdir, readFile, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { GitError } from '../src/errors.js';
import { findRevisions, type FindRevisionsOptions } from '../src/index.js';
import { startGitServer } from './helpers/git-server.js';
import { makeRepo, makeTempDir, repoAt, useGitConfig, type TestRepo } from './helpers/make-repo.js';

const during = vi.hoisted(() => ({
  spawn: (_args: readonly string[]): void => undefined,
  writeFile: (): void => undefined,
}));

vi.mock('node:child_process', async (importOriginal) => {
  const actual = await importOriginal<typeof ChildProcess>();

  const spawn = (command: string, args: string[], options: ChildProcess.SpawnOptions) => {
    const child = actual.spawn(command, args, options);

    setImmediate(() => {
      during.spawn(args);
    });

    return child;
  };

  return { ...actual, spawn };
});

vi.mock('node:fs/promises', async (importOriginal) => {
  const actual = await importOriginal<typeof FsPromises>();

  const writeFile: typeof actual.writeFile = async (...args) => {
    during.writeFile();

    return actual.writeFile(...args);
  };

  return { ...actual, writeFile };
});

const ADDRESS = 'https://github.com/acme/shop/pull/7';
const slashed = (path: string): string => path.replaceAll('\\', '/');

type Asked = Omit<FindRevisionsOptions, 'repoRoot'>;

let folder: string;
let author: TestRepo;
let reviewed: TestRepo;
let restoreConfig: () => Promise<void>;
const heads: Record<number, string> = {};

async function addFile(path: string): Promise<string> {
  await author.write(path, `export const file = '${path}';\n`);

  return author.commit(`add ${path}`);
}

async function pullRequest(number: number, from = 'main'): Promise<void> {
  await author.git('checkout', '--quiet', '-b', `pr-${String(number)}`, from);
  heads[number] = await addFile(`pr-${String(number)}.ts`);
  await author.git('update-ref', `refs/pull/${String(number)}/head`, 'HEAD');
  await author.git('checkout', '--quiet', 'main');
}

async function clone(name: string, ...options: string[]): Promise<TestRepo> {
  const dir = join(folder, name);

  await author.git(
    ...['clone', '--quiet', ...options],
    `file:///${slashed(join(folder, 'github', 'acme', 'shop.git')).replace(/^\//, '')}`,
    dir,
  );

  const repo = repoAt(dir);

  await repo.git('config', 'remote.origin.url', 'https://github.com/acme/shop.git');
  await repo.git(
    'config',
    `url.${slashed(join(folder, 'github'))}/.insteadOf`,
    'https://github.com/',
  );

  return repo;
}

beforeAll(async () => {
  restoreConfig = await useGitConfig();
  folder = await realpath(await makeTempDir('github'));
  await mkdir(join(folder, 'temp'));

  for (const name of ['TEMP', 'TMP', 'TMPDIR']) {
    vi.stubEnv(name, join(folder, 'temp'));
  }

  author = await makeRepo();
  await addFile('start.ts');
  await author.git('branch', 'develop');

  const github = join(folder, 'github', 'acme', 'shop.git');

  await author.git('init', '--quiet', '--bare', '--initial-branch=main', github);
  await repoAt(github).git('config', 'uploadpack.allowFilter', 'true');
  await author.git('push', '--quiet', github, 'main', 'develop');
  reviewed = await clone('reviewed');
  await reviewed.git('branch', 'marked');
  await reviewed.git('checkout', '--quiet', '-b', '7');
  await reviewed.write('branch-seven.ts', 'export {};\n');
  await reviewed.commit('a branch with a number');
  await reviewed.git('checkout', '--quiet', 'main');

  await pullRequest(7);
  await pullRequest(8);
  await pullRequest(9);
  await pullRequest(10);
  await author.git('checkout', '--quiet', 'develop');
  await addFile('on-develop.ts');
  await author.git('checkout', '--quiet', 'main');
  await pullRequest(11, 'develop');
  await addFile('newer-on-main.ts');
  await author.git('merge', '--no-ff', '--no-edit', '--quiet', 'pr-8');
  await author.git('merge', '--squash', '--quiet', 'pr-9');
  await author.commit('squashed');
  await author.git('cherry-pick', 'pr-10');
  await author.git('push', '--quiet', github, 'main', 'develop', 'refs/pull/*:refs/pull/*');
}, 120_000);

afterAll(async () => {
  vi.unstubAllEnvs();
  await author.cleanup();
  await rm(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  await restoreConfig();
});

afterEach(() => {
  during.spawn = () => undefined;
  during.writeFile = () => undefined;
});

async function open(options: Asked, repo = reviewed) {
  const { baseRef, headRef, adapter } = await findRevisions({ repoRoot: repo.dir, ...options });
  const revisions = await adapter.resolveRevisions({});

  try {
    const diff = await adapter.getUnifiedDiff(revisions);
    const changed = [...diff.matchAll(/^diff --git a\/.* b\/(.*)$/gm)].map((match) => match[1]);

    return { baseRef, headRef, changed, revisions };
  } finally {
    await revisions.cleanup();
  }
}

async function failure(call: Promise<unknown>): Promise<Error> {
  const error: unknown = await call.catch((thrown: unknown) => thrown);

  expect(error).toBeInstanceOf(Error);

  return error as Error;
}

function temporaryFolders(): string[] {
  return readdirSync(tmpdir()).filter((name) => name.startsWith('diffthread-'));
}

async function contentsOf(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { recursive: true, withFileTypes: true });
  const files = entries.map(async (entry) => {
    const path = join(entry.parentPath, entry.name);
    const content = entry.isFile() ? await readFile(path) : Buffer.from('');

    return `${path} ${String(content.length)} ${createHash('sha1').update(content).digest('hex')}`;
  });

  return (await Promise.all(files)).sort();
}

/** Expects that nothing in the repository changed, and that no temporary folder is left. */
async function expectNoTrace(repo: TestRepo, run: () => Promise<unknown>): Promise<void> {
  const before = { files: await contentsOf(repo.dir), folders: temporaryFolders() };

  await run();

  expect(await contentsOf(repo.dir)).toEqual(before.files);
  expect(temporaryFolders().filter((name) => !before.folders.includes(name))).toEqual([]);
}

describe('a pull request', { timeout: 120_000 }, () => {
  it.each([{ what: '7' }, { what: '#7' }, { what: ADDRESS }, { what: `${ADDRESS}/files?w=1` }])(
    'is opened by $what, and compared with the main branch there',
    async ({ what }) => {
      const { baseRef, headRef, changed, revisions } = await open({ what });

      expect({ baseRef, headRef, changed }).toEqual({
        baseRef: 'origin/main',
        headRef: 'pull request #7',
        changed: ['pr-7.ts'],
      });
      expect(revisions).toMatchObject({
        headRef: 'pull request #7',
        headCommit: heads[7],
        repoRoot: await realpath(reviewed.dir),
        hasUncommittedChanges: false,
      });
    },
  );

  it('is not opened by --head, which opens the branch with that number', async () => {
    const { headRef, changed } = await open({ headRef: '7' });

    expect(headRef).toBe('7');
    expect(changed).toEqual(['branch-seven.ts']);
  });

  it('is refused by an address that fits none of the remotes, which it names', async () => {
    for (const what of [
      'https://github.com/other/shop/pull/7',
      'https://example.com/acme/shop/pull/7',
    ]) {
      const error = await failure(findRevisions({ repoRoot: reviewed.dir, what }));

      expect(error).toBeInstanceOf(GitError);
      expect(error.message).toMatch(/origin \(github\.com\/acme\/shop\)/);
    }
  });

  it.each([
    'git@github.com:Acme/Shop.git',
    'ssh://git@ssh.github.com:443/acme/shop.git',
    'work-alias:acme/shop.git',
  ])('is found by its address behind the remote %s', async (address) => {
    const github = slashed(join(folder, 'github', 'acme', 'shop.git'));
    const repo = await clone(`behind-${createHash('sha1').update(address).digest('hex')}`);

    await repo.git('config', 'remote.origin.url', address);
    await repo.git('config', `url.${github}.insteadOf`, address);

    expect((await findRevisions({ repoRoot: repo.dir, what: ADDRESS })).headRef).toBe(
      'pull request #7',
    );
  });

  it.each([
    { how: 'with a merge commit', number: 8 },
    { how: 'squashed', number: 9 },
    { how: 'rebased', number: 10 },
  ])('shows its own changes when it was merged $how', async ({ number }) => {
    expect((await open({ what: String(number) })).changed).toEqual([`pr-${String(number)}.ts`]);
  });

  it('is compared with the branch --base names, there or in the reviewed repo', async () => {
    const there = await open({ what: '11', baseRef: 'develop' });
    const withRemote = await open({ what: '11', baseRef: 'origin/develop' });
    const here = await open({ what: '7', baseRef: 'marked' });

    expect(there).toMatchObject({ baseRef: 'origin/develop', changed: ['pr-11.ts'] });
    expect(withRemote).toMatchObject({ baseRef: 'origin/develop', changed: ['pr-11.ts'] });
    expect(here).toMatchObject({ baseRef: 'marked', changed: ['pr-7.ts'] });
  });

  it('that is not there is said to be missing, with the name of the repo that was asked', async () => {
    const error = await failure(findRevisions({ repoRoot: reviewed.dir, what: '99' }));

    expect(error).toMatchObject({ code: 'no-pull-request' });
    expect(error.message).toMatch(/github\.com\/acme\/shop has no pull request #99/);
    expect(error.message).toMatch(/issue.*address.*--head 99/s);
  });

  it('needs a remote', async () => {
    const repo = await makeRepo();

    try {
      await repo.commit('start');
      expect(await failure(findRevisions({ repoRoot: repo.dir, what: '7' }))).toMatchObject({
        code: 'no-pull-request',
        message: expect.stringContaining('no remote') as string,
      });
    } finally {
      await repo.cleanup();
    }
  });
});

describe('the reviewed repository after a pull request', { timeout: 120_000 }, () => {
  it('is unchanged when it went well, and the temporary folder is gone', async () => {
    await expectNoTrace(reviewed, async () => {
      expect((await open({ what: '7' })).changed).toEqual(['pr-7.ts']);
    });
  });

  it('is unchanged when opened from a linked worktree', async () => {
    const linked = repoAt(join(folder, 'linked'));

    await reviewed.git('worktree', 'add', '--quiet', '--detach', linked.dir);
    await expectNoTrace(reviewed, async () => {
      expect((await open({ what: '7' }, linked)).changed).toEqual(['pr-7.ts']);
    });
  });

  it.each([
    { kind: 'shallow', option: '--depth=1' },
    { kind: 'partial', option: '--filter=blob:none' },
  ])('is unchanged when it is a $kind clone, which lends no objects', async ({ kind, option }) => {
    const repo = await clone(kind, option);

    await expectNoTrace(repo, async () => {
      expect((await open({ what: '8' }, repo)).changed).toEqual(['pr-8.ts']);
      expect((await open({ what: '11', baseRef: 'develop' }, repo)).changed).toEqual(['pr-11.ts']);
    });

    await repo.git('branch', 'only-here');

    const error = await failure(
      findRevisions({ repoRoot: repo.dir, what: '7', baseRef: 'only-here' }),
    );

    expect(error.message).toMatch(/'only-here' is not a branch of github\.com\/acme\/shop/);
  });

  it('is unchanged when the download fails', async () => {
    const { adapter } = await findRevisions({ repoRoot: reviewed.dir, what: '7' });
    const github = repoAt(join(folder, 'github', 'acme', 'shop.git'));

    await github.git('update-ref', '-d', 'refs/pull/7/head');

    try {
      await expectNoTrace(reviewed, async () => {
        expect(await failure(adapter.resolveRevisions({}))).toBeInstanceOf(GitError);
      });
    } finally {
      await github.git('update-ref', 'refs/pull/7/head', heads[7] ?? '');
    }
  });

  const STOPS: { when: string; stopAt: (stop: () => void) => void }[] = [
    {
      when: 'before the folder says whose it is',
      stopAt: (stop) => {
        during.writeFile = stop;
      },
    },
    {
      when: 'in the download',
      stopAt: (stop) => {
        during.spawn = (args) => {
          if (args.includes('fetch')) {
            stop();
          }
        };
      },
    },
    {
      when: 'in the second checkout',
      stopAt: (stop) => {
        let checkouts = 0;

        during.spawn = (args) => {
          checkouts += args.includes('worktree') && args.includes('add') ? 1 : 0;

          if (checkouts === 2) {
            stop();
          }
        };
      },
    },
  ];

  it.each(STOPS)('is unchanged when it is stopped $when', async ({ stopAt }) => {
    const { adapter } = await findRevisions({ repoRoot: reviewed.dir, what: '7' });
    const controller = new AbortController();
    let wasStopped = false;

    await expectNoTrace(reviewed, async () => {
      stopAt(() => {
        wasStopped = true;
        controller.abort();
      });
      expect(await failure(adapter.resolveRevisions({ signal: controller.signal }))).toMatchObject({
        name: 'AbortError',
      });
    });
    expect(wasStopped).toBe(true);
  });

  it('is never written to: the checkouts belong to a repository in the temporary folder', async () => {
    const { adapter } = await findRevisions({ repoRoot: reviewed.dir, what: '7' });
    const revisions = await adapter.resolveRevisions({});

    try {
      const root = dirname(revisions.basePath);

      expect(await reviewed.git('worktree', 'list')).not.toContain(slashed(root));
      expect(await readFile(join(root, 'owner'), 'utf8')).toMatch(
        new RegExp(`^diffthread pid=${String(process.pid)} run=\\S+ host=.+`),
      );
      expect(existsSync(join(revisions.headPath, 'pr-7.ts'))).toBe(true);
    } finally {
      await revisions.cleanup();
      await revisions.cleanup();
    }
  });
});

describe('without a pull request number', { timeout: 120_000 }, () => {
  it('no request leaves the computer', async () => {
    const server = await startGitServer((_request, response) => {
      response.writeHead(404);
      response.end();
    });

    try {
      const repo = await clone('counted');

      await repo.git('config', 'remote.origin.url', `${server.origin}/acme/shop.git`);
      await repo.git('checkout', '--quiet', '-b', 'feature');
      await repo.write('feature.ts', 'export {};\n');
      await repo.commit('a feature');

      for (const options of [{ what: 'feature' }, { headRef: 'feature' }, {}]) {
        expect((await open(options, repo)).changed).toEqual(['feature.ts']);
      }

      expect(server.requests).toHaveLength(0);
      await failure(findRevisions({ repoRoot: repo.dir, what: '7' }));
      expect(server.requests.length).toBeGreaterThan(0);
    } finally {
      await server.stop();
    }
  });
});
