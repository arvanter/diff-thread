import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { cp, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

const exec = promisify(execFile);

export interface FixtureRepo {
  repoRoot: string;
  baseRef: string;
  headRef: string;
  cleanup: () => Promise<void>;
}

export interface FixtureRepoOptions {
  /**
   * Commits with `core.autocrlf=true` from a working tree whose files have
   * CRLF line endings, as a Windows checkout would. Defaults to false:
   * `core.autocrlf=false` and the fixture's bytes as they are.
   */
  autocrlf?: boolean;
}

const EMPTY_GLOBAL_CONFIG = 'gitconfig';

function isolatedGitEnvironment(repoRoot: string): NodeJS.ProcessEnv {
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !name.toUpperCase().startsWith('GIT_')),
  );

  return {
    ...env,
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: join(dirname(repoRoot), EMPTY_GLOBAL_CONFIG),
  };
}

async function git(repoRoot: string, args: string[]): Promise<string> {
  const { stdout } = await exec('git', args, {
    cwd: repoRoot,
    env: isolatedGitEnvironment(repoRoot),
  });

  return stdout.trim();
}

async function convertToCrlf(dir: string): Promise<void> {
  const entries = await readdir(dir, { withFileTypes: true });

  for (const entry of entries) {
    const path = join(dir, entry.name);

    if (entry.isDirectory() && entry.name !== '.git') {
      await convertToCrlf(path);
    } else if (entry.isFile()) {
      const content = await readFile(path, 'utf8');

      await writeFile(path, content.replace(/\r?\n/g, '\r\n'));
    }
  }
}

async function commitSnapshot(
  repoRoot: string,
  sourceDir: string,
  { message, crlf }: { message: string; crlf: boolean },
): Promise<string> {
  const entries = await readdir(repoRoot);

  await Promise.all(
    entries
      .filter((entry) => entry !== '.git')
      .map((entry) => rm(join(repoRoot, entry), { recursive: true, force: true })),
  );
  await git(repoRoot, ['read-tree', '--empty']);
  await cp(sourceDir, repoRoot, { recursive: true });

  if (crlf) {
    await convertToCrlf(repoRoot);
  }

  await git(repoRoot, ['add', '-A']);
  await git(repoRoot, ['commit', '-m', message, '--allow-empty']);

  return git(repoRoot, ['rev-parse', 'HEAD']);
}

export async function buildFixtureRepo(
  fixtureDir: string,
  options: FixtureRepoOptions = {},
): Promise<FixtureRepo> {
  const tempDir = await mkdtemp(join(tmpdir(), 'diffthread-fixture-'));
  const repoRoot = join(tempDir, 'repo');

  const cleanup = async (): Promise<void> => {
    await rm(tempDir, { recursive: true, force: true });
  };

  try {
    await writeFile(join(tempDir, EMPTY_GLOBAL_CONFIG), '');
    await mkdir(repoRoot);
    await git(repoRoot, ['init', '--initial-branch=main']);
    await git(repoRoot, ['config', 'user.email', 'fixtures@diffthread.dev']);
    await git(repoRoot, ['config', 'user.name', 'DiffThread Fixtures']);
    const crlf = options.autocrlf ?? false;

    await git(repoRoot, ['config', 'core.autocrlf', String(crlf)]);

    const baseRef = await commitSnapshot(repoRoot, join(fixtureDir, 'base'), {
      message: 'base',
      crlf,
    });
    const headRef = await commitSnapshot(repoRoot, join(fixtureDir, 'head'), {
      message: 'head',
      crlf,
    });

    return { repoRoot, baseRef, headRef, cleanup };
  } catch (error) {
    await cleanup();

    throw error;
  }
}
