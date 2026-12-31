import { GitError, GitErrorCode } from './errors.js';
import { runGit } from './run-git.js';

const MINIMUM_GIT_VERSION = { major: 2, minor: 33 } as const;

let check: Promise<void> | undefined;

export function isSupportedGitVersion(versionOutput: string): boolean {
  const match = /(\d+)\.(\d+)/.exec(versionOutput);

  if (match === null) {
    return false;
  }

  const major = Number(match[1]);
  const minor = Number(match[2]);

  return (
    major > MINIMUM_GIT_VERSION.major ||
    (major === MINIMUM_GIT_VERSION.major && minor >= MINIMUM_GIT_VERSION.minor)
  );
}

async function readVersion(signal?: AbortSignal): Promise<void> {
  const output = (await runGit(['version'], { signal })).trim();

  if (!isSupportedGitVersion(output)) {
    const { major, minor } = MINIMUM_GIT_VERSION;

    throw new GitError(
      GitErrorCode.gitTooOld,
      `${output} is too old. DiffThread needs git ${String(major)}.${String(minor)} or later.`,
    );
  }
}

export function ensureGitVersion(signal?: AbortSignal): Promise<void> {
  check ??= readVersion(signal).catch((error: unknown) => {
    check = undefined;

    throw error;
  });

  return check;
}
