import { readdir, readFile, rm } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { compareCodePoints } from './compare-code-points.js';
import { runGit } from './run-git.js';

function samePath(a: string, b: string): boolean {
  const left = resolve(a);
  const right = resolve(b);

  return process.platform === 'win32' ? left.toLowerCase() === right.toLowerCase() : left === right;
}

async function readGitdir(adminDir: string): Promise<string | undefined> {
  try {
    return (await readFile(join(adminDir, 'gitdir'), 'utf8')).trim();
  } catch {
    return undefined;
  }
}

async function findAdminDir(repoRoot: string, worktreePath: string): Promise<string | undefined> {
  const commonDir = (await runGit(['rev-parse', '--git-common-dir'], { cwd: repoRoot })).trim();
  const adminRoot = join(resolve(repoRoot, commonDir), 'worktrees');
  const ids = await readdir(adminRoot).catch(() => []);

  for (const id of ids.sort(compareCodePoints)) {
    const gitdir = await readGitdir(join(adminRoot, id));

    if (gitdir !== undefined && samePath(dirname(gitdir), worktreePath)) {
      return join(adminRoot, id);
    }
  }

  return undefined;
}

export async function removeAdminEntry(repoRoot: string, worktreePath: string): Promise<void> {
  const adminDir = await findAdminDir(repoRoot, worktreePath);

  if (adminDir !== undefined) {
    await rm(adminDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}
