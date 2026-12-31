import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';

const exec = promisify(execFile);

const PINNED = [
  '-c',
  'user.name=DiffThread Tests',
  '-c',
  'user.email=tests@diffthread.dev',
  '-c',
  'commit.gpgsign=false',
  '-c',
  'core.autocrlf=false',
  '-c',
  'core.fsync=none',
  '-c',
  'maintenance.auto=false',
  '-c',
  'core.hooksPath=.diffthread-test-no-hooks',
];

export interface TestRepo {
  dir: string;
  git: (...args: string[]) => Promise<string>;
  write: (path: string, content: string | Buffer) => Promise<void>;
  remove: (path: string) => Promise<void>;
  commit: (message: string) => Promise<string>;
  cleanup: () => Promise<void>;
}

export async function makeTempDir(label: string): Promise<string> {
  return mkdtemp(join(tmpdir(), `dt-vcs-test-${label}-`));
}

export async function makeRepo(): Promise<TestRepo> {
  const repo = repoAt(await makeTempDir('repo'));

  await repo.git('init', '--initial-branch=main');

  return repo;
}

/** A folder that is a git repository, or will be one. */
export function repoAt(dir: string): TestRepo {
  const git = async (...args: string[]): Promise<string> => {
    const { stdout } = await exec('git', [...PINNED, ...args], {
      cwd: dir,
      maxBuffer: 64 * 1024 * 1024,
    });

    return stdout.trim();
  };

  return {
    dir,
    git,
    write: async (path, content) => {
      await mkdir(dirname(join(dir, path)), { recursive: true });
      await writeFile(join(dir, path), content);
    },
    remove: async (path) => {
      await rm(join(dir, path), { force: true });
    },
    commit: async (message) => {
      await git('add', '-A');
      await git('commit', '--allow-empty', '-m', message);

      return git('rev-parse', 'HEAD');
    },
    cleanup: async () => {
      await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    },
  };
}

export async function useGitConfig(lines: string[] = []): Promise<() => Promise<void>> {
  const dir = await makeTempDir('config');
  const file = join(dir, 'gitconfig');
  const previous = {
    global: process.env.GIT_CONFIG_GLOBAL,
    noSystem: process.env.GIT_CONFIG_NOSYSTEM,
  };

  await writeFile(file, `${lines.join('\n')}\n`);
  process.env.GIT_CONFIG_GLOBAL = file;
  process.env.GIT_CONFIG_NOSYSTEM = '1';

  return async () => {
    restoreEnv('GIT_CONFIG_GLOBAL', previous.global);
    restoreEnv('GIT_CONFIG_NOSYSTEM', previous.noSystem);
    await rm(dir, { recursive: true, force: true });
  };
}

export function restoreEnv(name: string, value: string | undefined): void {
  if (value === undefined) {
    // eslint-disable-next-line @typescript-eslint/no-dynamic-delete -- restoring the environment needs a computed key
    delete process.env[name];
  } else {
    process.env[name] = value;
  }
}
