import { readdir, readFile, rm } from 'node:fs/promises';
import { hostname, tmpdir } from 'node:os';
import { basename, dirname, isAbsolute, join } from 'node:path';
import { runGit } from './run-git.js';
import { REMOVE_RETRIES } from './worktree-admin.js';
import { CHECKOUT_ROOT_PREFIX, OWNER_FILE, removeWorktree } from './worktrees.js';

export interface WorktreeEntry {
  path: string;
  lockReason: string | undefined;
}

export function parseWorktreeList(porcelain: string): WorktreeEntry[] {
  const entries: WorktreeEntry[] = [];

  for (const line of porcelain.split('\n')) {
    const current = entries.at(-1);

    if (line.startsWith('worktree ')) {
      entries.push({ path: line.slice('worktree '.length), lockReason: undefined });
    } else if (current !== undefined && (line === 'locked' || line.startsWith('locked '))) {
      current.lockReason = line.slice('locked'.length).trim();
    }
  }

  return entries;
}

export function isProcessAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);

    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM';
  }
}

function localOwnerPid(owner: string | undefined): number | undefined {
  const match = /^diffthread pid=(\d+) run=\S+ host=(.+)$/.exec(owner ?? '');

  const pid = Number(match?.[1]);

  return match?.[2] === hostname() && pid > 0 ? pid : undefined;
}

export function isStale(entry: WorktreeEntry): boolean {
  const pid = localOwnerPid(entry.lockReason);
  const inCheckoutRoot =
    isAbsolute(entry.path) && basename(dirname(entry.path)).startsWith(CHECKOUT_ROOT_PREFIX);

  return pid !== undefined && inCheckoutRoot && !isProcessAlive(pid);
}

async function removeStale(repoRoot: string, path: string): Promise<void> {
  try {
    await removeWorktree(repoRoot, path);
    await rm(dirname(path), REMOVE_RETRIES);
  } catch {
    return;
  }
}

export async function sweepStaleWorktrees(repoRoot: string, signal?: AbortSignal): Promise<void> {
  let listing: string;

  try {
    listing = await runGit(['worktree', 'list', '--porcelain'], { cwd: repoRoot, signal });
  } catch (error) {
    if (signal?.aborted === true) {
      throw error;
    }

    return;
  }

  for (const entry of parseWorktreeList(listing).filter(isStale)) {
    if (signal?.aborted === true) {
      return;
    }

    await removeStale(repoRoot, entry.path);
  }
}

async function isLeftOver(folder: string): Promise<boolean> {
  try {
    const pid = localOwnerPid(await readFile(join(folder, OWNER_FILE), 'utf8'));

    return pid !== undefined && !isProcessAlive(pid);
  } catch {
    return false;
  }
}

export async function sweepStaleFolders(signal?: AbortSignal): Promise<void> {
  const entries = await readdir(tmpdir(), { withFileTypes: true }).catch(() => []);
  const folders = entries
    .filter((entry) => entry.isDirectory() && entry.name.startsWith(CHECKOUT_ROOT_PREFIX))
    .map((entry) => join(tmpdir(), entry.name));

  for (const folder of folders) {
    if (signal?.aborted === true) {
      return;
    }

    if (await isLeftOver(folder)) {
      await rm(folder, REMOVE_RETRIES).catch(() => undefined);
    }
  }
}
