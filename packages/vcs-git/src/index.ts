import { hasUncommittedChanges } from './checkout-status.js';
import { ensureGitVersion } from './git-version.js';
import { readRemote } from './remote.js';
import { findRepoRoot } from './repo-root.js';
import { resolveCommits } from './resolve-refs.js';
import { sweepStaleWorktrees } from './stale-sweep.js';
import { unifiedDiff } from './unified-diff.js';
import { createCheckouts } from './worktrees.js';

export { GitError, type GitErrorCode } from './errors.js';

export interface ResolveRevisionsOptions {
  repoRoot: string;
  baseRef: string;
  /** Defaults to `HEAD`. */
  headRef?: string;
  signal?: AbortSignal;
}

export interface ResolvedRevisions {
  repoRoot: string;
  headRef: string;
  baseCommit: string;
  headCommit: string;
  basePath: string;
  headPath: string;
  remote?: { url: string; id: string };
  hasUncommittedChanges: boolean;
  cleanup: () => Promise<void>;
}

/** Requires git 2.33 or later. Failures reject with a `GitError`. */
export async function resolveRevisions(
  options: ResolveRevisionsOptions,
): Promise<ResolvedRevisions> {
  const { signal } = options;
  const headRef = options.headRef ?? 'HEAD';

  await ensureGitVersion(signal);

  const repoRoot = await findRepoRoot(options.repoRoot, signal);
  const commits = await resolveCommits(repoRoot, { baseRef: options.baseRef, headRef }, signal);
  const dirty = await hasUncommittedChanges(repoRoot, signal);
  const remote = await readRemote(repoRoot, signal);

  await sweepStaleWorktrees(repoRoot, signal);

  const checkouts = await createCheckouts(repoRoot, commits, signal);

  return {
    repoRoot,
    headRef,
    ...commits,
    basePath: checkouts.basePath,
    headPath: checkouts.headPath,
    ...(remote === undefined ? {} : { remote }),
    hasUncommittedChanges: dirty,
    cleanup: checkouts.cleanup,
  };
}

export function getUnifiedDiff(
  revisions: ResolvedRevisions,
  signal?: AbortSignal,
): Promise<string> {
  return unifiedDiff(revisions.headPath, revisions, signal);
}
