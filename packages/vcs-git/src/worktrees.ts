import { realpathSync } from 'node:fs';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { hostname, tmpdir } from 'node:os';
import { join } from 'node:path';
import { FILTER_KEYS, listConfigSubsections } from './config-keys.js';
import type { CommitPair } from './resolve-refs.js';
import { removeAdminEntry } from './worktree-admin.js';
import { runGit, runGitRaw } from './run-git.js';

export const CHECKOUT_ROOT_PREFIX = 'diffthread-';

export function lockReason(pid: number, host: string = hostname()): string {
  return `diffthread pid=${String(pid)} host=${host}`;
}

export interface Checkouts {
  basePath: string;
  headPath: string;
  cleanup: () => Promise<void>;
}

interface WorktreeSpec {
  path: string;
  commit: string;
  hooksPath: string;
}

const REMOVE_RETRIES = { recursive: true, force: true, maxRetries: 5, retryDelay: 200 } as const;

const PINNED_CHECKOUT_CONFIG = [
  'core.attributesFile=/dev/null',
  'core.autocrlf=false',
  'core.eol=lf',
  'core.symlinks=false',
  'core.longpaths=true',
  'core.sparseCheckout=false',
];

async function userConfigOverrides(repoRoot: string, signal?: AbortSignal): Promise<string[]> {
  const hooks = await listConfigSubsections(repoRoot, String.raw`^hook\..+\.event$`, signal);
  const filters = await listConfigSubsections(repoRoot, FILTER_KEYS, signal);

  return [
    ...hooks.map((name) => `hook.${name}.enabled=false`),
    ...filters.flatMap((name) => [
      `filter.${name}.process=`,
      `filter.${name}.smudge=cat`,
      `filter.${name}.required=false`,
    ]),
  ];
}

async function addWorktree(
  repoRoot: string,
  spec: WorktreeSpec,
  signal?: AbortSignal,
): Promise<void> {
  const config = [
    ...(await userConfigOverrides(repoRoot, signal)),
    `core.hooksPath=${spec.hooksPath}`,
    ...PINNED_CHECKOUT_CONFIG,
  ];

  await runGit(
    [
      ...config.flatMap((setting) => ['-c', setting]),
      ...['worktree', 'add', '--detach', '--lock', '--reason', lockReason(process.pid)],
      spec.path,
      spec.commit,
    ],
    { cwd: repoRoot, signal, env: { GIT_LFS_SKIP_SMUDGE: '1' } },
  );
}

export async function removeWorktree(repoRoot: string, path: string): Promise<void> {
  const removed = await runGitRaw(
    ['-c', 'core.longpaths=true', 'worktree', 'remove', '--force', '--force', path],
    { cwd: repoRoot },
  );

  if (removed.exitCode === 0) {
    return;
  }

  await rm(path, REMOVE_RETRIES);
  await removeAdminEntry(repoRoot, path);
}

async function removeCheckouts(repoRoot: string, root: string, paths: string[]): Promise<void> {
  const errors: unknown[] = [];

  const attempt = async (step: () => Promise<unknown>): Promise<void> => {
    try {
      await step();
    } catch (error) {
      errors.push(error);
    }
  };

  for (const path of paths) {
    await attempt(() => removeWorktree(repoRoot, path));
  }

  await attempt(() => rm(root, REMOVE_RETRIES));

  if (errors.length > 0) {
    throw new AggregateError(errors, `Could not fully remove the temporary checkouts in ${root}.`);
  }
}

async function makeCheckoutRoot(): Promise<string> {
  const created = await mkdtemp(join(tmpdir(), CHECKOUT_ROOT_PREFIX));

  try {
    return realpathSync.native(created);
  } catch (error) {
    await rm(created, REMOVE_RETRIES);

    throw error;
  }
}

function retryableCleanup(remove: () => Promise<void>): () => Promise<void> {
  let pending: Promise<void> | undefined;

  return () => {
    pending ??= remove().catch((error: unknown) => {
      pending = undefined;

      throw error;
    });

    return pending;
  };
}

export async function createCheckouts(
  repoRoot: string,
  commits: CommitPair,
  signal?: AbortSignal,
): Promise<Checkouts> {
  const root = await makeCheckoutRoot();
  const hooksPath = join(root, 'hooks');
  const basePath = join(root, 'base');
  const headPath = join(root, 'head');
  const cleanup = retryableCleanup(() => removeCheckouts(repoRoot, root, [basePath, headPath]));

  try {
    await mkdir(hooksPath);
    await addWorktree(repoRoot, { path: basePath, commit: commits.baseCommit, hooksPath }, signal);
    await addWorktree(repoRoot, { path: headPath, commit: commits.headCommit, hooksPath }, signal);
  } catch (error) {
    await cleanup().catch((cleanupError: unknown) => {
      throw new AggregateError(
        [error, cleanupError],
        `Could not create the temporary checkouts, nor fully remove them from ${root}.`,
        { cause: error },
      );
    });

    throw error;
  }

  return { basePath, headPath, cleanup };
}
