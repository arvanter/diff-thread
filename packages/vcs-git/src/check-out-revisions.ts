import { hasUncommittedChanges } from './checkout-status.js';
import { readRemote } from './remote.js';
import type { CommitPair } from './resolve-refs.js';
import { sweepStaleFolders, sweepStaleWorktrees } from './stale-sweep.js';
import { unifiedDiff } from './unified-diff.js';
import { createCheckouts } from './worktrees.js';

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

export interface FoundCommits extends CommitPair {
  repoRoot: string;
  headRef: string;
}

export async function checkOutRevisions(
  { repoRoot, headRef, baseCommit, headCommit }: FoundCommits,
  signal?: AbortSignal,
): Promise<ResolvedRevisions> {
  const commits = { baseCommit, headCommit };
  const dirty = await hasUncommittedChanges(repoRoot, signal);
  const remote = await readRemote(repoRoot, signal);

  await sweepStaleWorktrees(repoRoot, signal);
  await sweepStaleFolders(signal);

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
