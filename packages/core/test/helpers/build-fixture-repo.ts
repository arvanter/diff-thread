import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import {
  appendFile,
  cp,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  symlink,
  writeFile,
} from 'node:fs/promises';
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
  /**
   * A folder inside the fixture whose contents are copied, after both
   * commits, to `<repo>/node_modules` as untracked files: the fixture's
   * "installed packages".
   */
  installed?: string;
  /** Places the `installed` overlay in the folder above the repo instead. */
  installedAbove?: boolean;
  /** Directory links inside the overlay: path under `node_modules` → repo-relative target. */
  links?: Readonly<Record<string, string>>;
}

const GLOBAL_CONFIG = 'gitconfig';
const FASTER_WRITES = ['[core]', 'fsync = none', '[maintenance]', 'auto = false', ''].join('\n');
const FIXED_COMMIT_DATE = '1767225600 +0000';

function isolatedGitEnvironment(repoRoot: string): NodeJS.ProcessEnv {
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !name.toUpperCase().startsWith('GIT_')),
  );

  return {
    ...env,
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: join(dirname(repoRoot), GLOBAL_CONFIG),
    GIT_AUTHOR_DATE: FIXED_COMMIT_DATE,
    GIT_COMMITTER_DATE: FIXED_COMMIT_DATE,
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

async function initRepo(repoRoot: string, crlf: boolean): Promise<void> {
  await git(repoRoot, ['init', '--initial-branch=main', '--object-format=sha1']);

  const settings = [
    '[user]',
    'email = fixtures@diffthread.dev',
    'name = DiffThread Fixtures',
    '[core]',
    `autocrlf = ${String(crlf)}`,
    'fileMode = false',
    '',
  ];

  await appendFile(join(repoRoot, '.git', 'config'), settings.join('\n'));
}

async function removeSnapshot(repoRoot: string): Promise<void> {
  const entries = await readdir(repoRoot);

  await Promise.all(
    entries
      .filter((entry) => entry !== '.git')
      .map((entry) => rm(join(repoRoot, entry), { recursive: true, force: true })),
  );
  await git(repoRoot, ['read-tree', '--empty']);
}

async function commitSnapshot(
  repoRoot: string,
  sourceDir: string,
  { message, crlf }: { message: string; crlf: boolean },
): Promise<void> {
  await cp(sourceDir, repoRoot, { recursive: true });

  if (crlf) {
    await convertToCrlf(repoRoot);
  }

  await git(repoRoot, ['add', '-A']);
  await git(repoRoot, ['commit', '-m', message, '--allow-empty']);
}

async function installPackages(
  fixtureDir: string,
  repoRoot: string,
  options: FixtureRepoOptions,
): Promise<void> {
  if (options.installed === undefined) {
    return;
  }

  const nodeModules = join(
    options.installedAbove === true ? dirname(repoRoot) : repoRoot,
    'node_modules',
  );

  await cp(join(fixtureDir, options.installed), nodeModules, { recursive: true });

  for (const [linkPath, target] of Object.entries(options.links ?? {})) {
    const link = join(nodeModules, linkPath);

    await mkdir(dirname(link), { recursive: true });
    await symlink(join(repoRoot, target), link, process.platform === 'win32' ? 'junction' : 'dir');
  }
}

/**
 * Builds a two-commit git repo from a fixture's `base/` and `head/` in a
 * new temp directory. Commit identity and dates are fixed, so the same
 * fixture and options give the same commit hashes on every run and OS.
 */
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
    await writeFile(join(tempDir, GLOBAL_CONFIG), FASTER_WRITES);
    await mkdir(repoRoot);

    const crlf = options.autocrlf ?? false;

    await initRepo(repoRoot, crlf);
    await commitSnapshot(repoRoot, join(fixtureDir, 'base'), { message: 'base', crlf });
    await removeSnapshot(repoRoot);
    await commitSnapshot(repoRoot, join(fixtureDir, 'head'), { message: 'head', crlf });

    const commits = await git(repoRoot, ['rev-parse', 'HEAD~1', 'HEAD']);
    const [baseRef = '', headRef = ''] = commits.split('\n');

    await installPackages(fixtureDir, repoRoot, options);

    return { repoRoot, baseRef, headRef, cleanup };
  } catch (error) {
    await cleanup();

    throw error;
  }
}
