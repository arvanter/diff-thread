import { readdir, readFile, rm } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { compareCodePoints } from './compare-code-points.js';
import { runGit } from './run-git.js';

export const REMOVE_RETRIES = {
  recursive: true,
  force: true,
  maxRetries: 5,
  retryDelay: 200,
} as const;

function samePath(a: string, b: string): boolean {
  const left = resolve(a);
  const right = resolve(b);

  return process.platform === 'win32' ? left.toLowerCase() === right.toLowerCase() : left === right;
}

async function readEntryFile(adminDir: string, name: string): Promise<string | undefined> {
  try {
    return (await readFile(join(adminDir, name), 'utf8')).trim();
  } catch {
    return undefined;
  }
}

async function listAdminDirs(repoRoot: string): Promise<string[]> {
  const commonDir = (await runGit(['rev-parse', '--git-common-dir'], { cwd: repoRoot })).trim();
  const adminRoot = join(resolve(repoRoot, commonDir), 'worktrees');
  const ids = await readdir(adminRoot).catch(() => []);

  return ids.sort(compareCodePoints).map((id) => join(adminRoot, id));
}

async function findAdminDir(repoRoot: string, worktreePath: string): Promise<string | undefined> {
  for (const adminDir of await listAdminDirs(repoRoot)) {
    const gitdir = await readEntryFile(adminDir, 'gitdir');

    if (gitdir !== undefined && samePath(dirname(gitdir), worktreePath)) {
      return adminDir;
    }
  }

  return undefined;
}

export async function removeAdminEntry(repoRoot: string, worktreePath: string): Promise<void> {
  const adminDir = await findAdminDir(repoRoot, worktreePath);

  if (adminDir !== undefined) {
    await rm(adminDir, REMOVE_RETRIES);
  }
}

export async function removeLockedEntries(repoRoot: string, lockReason: string): Promise<void> {
  for (const adminDir of await listAdminDirs(repoRoot)) {
    if ((await readEntryFile(adminDir, 'locked')) === lockReason) {
      await rm(adminDir, REMOVE_RETRIES);
    }
  }
}
