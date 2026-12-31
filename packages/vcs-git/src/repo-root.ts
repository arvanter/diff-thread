import { realpathSync } from 'node:fs';
import { stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { GitError, GitErrorCode } from './errors.js';
import { runGitRaw } from './run-git.js';

async function isDirectory(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isDirectory();
  } catch {
    return false;
  }
}

function notARepo(directory: string, detail?: string): GitError {
  return new GitError(
    GitErrorCode.notARepo,
    `${directory} is not inside a git working tree.`,
    ...(detail === undefined ? [] : [detail.trim()]),
  );
}

export async function findRepoRoot(directory: string, signal?: AbortSignal): Promise<string> {
  const cwd = resolve(directory);

  if (!(await isDirectory(cwd))) {
    throw new GitError(GitErrorCode.notARepo, `${cwd} is not a directory.`);
  }

  const bare = await runGitRaw(['rev-parse', '--is-bare-repository'], { cwd, signal });

  if (bare.exitCode !== 0) {
    throw notARepo(cwd, bare.stderr);
  }

  if (bare.stdout.trim() === 'true') {
    throw new GitError(
      GitErrorCode.notARepo,
      `${cwd} is a bare repository. DiffThread needs a repository with a working tree.`,
    );
  }

  const topLevel = await runGitRaw(['rev-parse', '--show-toplevel'], { cwd, signal });
  const path = topLevel.stdout.trim();

  if (topLevel.exitCode !== 0 || path === '') {
    throw notARepo(cwd, topLevel.stderr);
  }

  return realpathSync.native(resolve(path));
}
