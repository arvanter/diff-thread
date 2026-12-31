import { GitError, GitErrorCode } from './errors.js';
import { compareCodePoints } from './compare-code-points.js';
import { runGitRaw } from './run-git.js';

export async function listConfigKeys(
  cwd: string,
  pattern: string,
  signal?: AbortSignal,
): Promise<string[]> {
  const result = await runGitRaw(['config', '--name-only', '--get-regexp', pattern], {
    cwd,
    signal,
  });

  if (result.exitCode !== 0 && result.exitCode !== 1) {
    throw new GitError(GitErrorCode.gitFailed, 'git config failed.', result.stderr.trim());
  }

  return [...new Set(result.stdout.split('\n').map((key) => key.trim()))]
    .filter((key) => key !== '')
    .sort(compareCodePoints);
}

export async function listConfigSubsections(
  cwd: string,
  pattern: string,
  signal?: AbortSignal,
): Promise<string[]> {
  const keys = await listConfigKeys(cwd, pattern, signal);
  const names = keys.map((key) => key.slice(key.indexOf('.') + 1, key.lastIndexOf('.')));

  return [...new Set(names)];
}

export const PARTIAL_CLONE_KEYS = String.raw`^(extensions\.partialclone|remote\..+\.promisor)$`;
export const FILTER_KEYS = String.raw`^filter\..+\.[a-z]+$`;
