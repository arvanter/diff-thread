import { resolveRevisions as gitResolveRevisions } from '@diffthread/vcs-git';
import type { RepoRef } from '../types/index.js';

export interface ResolveRevisionsOptions {
  /** Stable short id for this repo within the Walkthrough, e.g. the directory name. */
  repoId: string;
  /** Absolute path to the repository root. */
  repoRoot: string;
  baseRef: string;
  /** Defaults to the working tree when omitted. */
  headRef?: string;
  remoteUrl?: string;
}

export interface ResolvedRepo {
  repo: RepoRef;
  baseWorktreePath: string;
  headPath: string;
  cleanup: () => Promise<void>;
}

/**
 * Stage 1 of the analysis pipeline.
 *
 * Thin wrapper around `@diffthread/vcs-git`'s `resolveRevisions`: this is
 * the one place DiffThread's own data model (`RepoRef`) meets the
 * git-specific worktree result. Keeping the mapping here — rather than
 * teaching `vcs-git` about `RepoRef` — is what lets a future non-git VCS
 * adapter slot in without `vcs-git` and `core` depending on each other in
 * both directions.
 *
 * Not yet implemented — stubbed for M1 scaffolding. Delegates to
 * `vcs-git`, which is itself a stub, so calling this throws there first.
 */
export async function resolveRevisions(options: ResolveRevisionsOptions): Promise<ResolvedRepo> {
  const resolved = await gitResolveRevisions({
    repoRoot: options.repoRoot,
    baseRef: options.baseRef,
    ...(options.headRef !== undefined ? { headRef: options.headRef } : {}),
  });
  return {
    repo: {
      id: options.repoId,
      root: options.repoRoot,
      ...(options.remoteUrl !== undefined ? { remoteUrl: options.remoteUrl } : {}),
    },
    baseWorktreePath: resolved.baseWorktreePath,
    headPath: resolved.headPath,
    cleanup: resolved.cleanup,
  };
}
